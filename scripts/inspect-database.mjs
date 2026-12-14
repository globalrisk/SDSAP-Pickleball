import { createTestDatabase } from './test-database.mjs'

const [object, ...extra] = process.argv.slice(2)
if (!object || extra.length || !/^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/.test(object)) {
  console.error('Usage: npm run inspect:database -- schema.object')
  process.exitCode = 2
} else {
  const db = await createTestDatabase()
  try {
    const params = object.split('.')
    const { rows: relations } = await db.query(`
      SELECT c.oid, c.relkind, c.relrowsecurity AS rls, c.relforcerowsecurity AS forced
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = $1 AND c.relname = $2 AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
    `, params)
    const { rows: functions } = await db.query(`
      SELECT pg_get_function_identity_arguments(p.oid) AS arguments,
             pg_get_function_result(p.oid) AS result, p.prosecdef AS definer
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = $1 AND p.proname = $2 AND p.prokind = 'f'
      ORDER BY arguments
    `, params)

    const relation = relations[0]
    if (relation) {
      const { rows: columns } = await db.query(`
        SELECT attname AS name, format_type(atttypid, atttypmod) AS type, attnotnull AS required
        FROM pg_attribute
        WHERE attrelid = $1 AND attnum > 0 AND NOT attisdropped
        ORDER BY attnum
      `, [relation.oid])
      const { rows: policies } = await db.query(`
        SELECT policyname, cmd, array_to_string(roles, ', ') AS roles
        FROM pg_policies WHERE schemaname = $1 AND tablename = $2
        ORDER BY policyname
      `, params)
      const kind = { r: 'Table', p: 'Partitioned table', v: 'View', m: 'Materialized view', f: 'Foreign table' }
      const rls = relation.rls ? (relation.forced ? 'forced' : 'on') : 'off'
      const security = ['r', 'p'].includes(relation.relkind) ? ` (RLS ${rls})` : ''
      console.log(`${kind[relation.relkind]} ${object}${security}`)
      for (const column of columns) console.log(`  ${column.name} ${column.type}${column.required ? ' NOT NULL' : ''}`)
      for (const policy of policies) console.log(`  Policy ${policy.policyname}: ${policy.cmd} for ${policy.roles}`)
    }
    for (const fn of functions) {
      console.log(`Function ${object}(${fn.arguments}) -> ${fn.result} (SECURITY ${fn.definer ? 'DEFINER' : 'INVOKER'})`)
    }
    if (!relation && !functions.length) {
      console.error(`No relation or function named ${object} in the local migration schema.`)
      process.exitCode = 1
    }
  } finally { await db.close() }
}
