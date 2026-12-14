---
name: sdsap-database-contract
description: Trace and verify SDSAP Supabase contracts when changing a migration, RPC, RLS policy, or the client shape that consumes it.
---

# Verify a database contract

1. Find the client call and search the exact object name in `supabase/migrations`, newest definitions first. Use `npm run inspect:database -- public.<name>` for effective columns, RLS policy names or RPC overloads in the working-tree schema.
2. Check who may call or write, which league or player owns the data, and how the operation behaves on retry or with pre-existing rows. Verify function grants and policy predicates from SQL. Update the feature types and API adapter when the contract changes.
3. Run `npm run test:database -- <fixture.sql>` and the adjacent Vitest API or integration file. Include existing anonymous, linked-player and admin cases relevant to the change. Run the full SQL suite when several contracts or migration ordering can be affected.
4. Use [database and release checks](../../../docs/repository-map.md#database-and-release-checks) for fixtures and hosted verification. Obtain authorization before applying a migration outside disposable tests.
