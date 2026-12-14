# SDSAP Pickleball Leagues

This multi-league pickleball app uses Vite, React, TypeScript, Tailwind, React Router, TanStack Query and Supabase. PostgreSQL migrations own schema, permissions and atomic writes. The Fast Team Duel solver uses Python 3.12 and OR-Tools behind `/api/duel-solve` on Vercel.

## Start with the affected code

- Start at the named file or symbol and its nearest test. Use the [repository map](docs/repository-map.md) for unfamiliar ownership or cross-module work.
- Routes live in `src/App.tsx`, UI in `src/pages` and `src/components`, queries in `src/hooks`, domain code and Supabase adapters in `src/lib`, and shared types in `src/types.ts`.
- Keep pure calculations testable outside React. Reuse existing Supabase adapters, query keys, refresh paths and atomic RPCs. Verify the current SQL contract when changing a client payload or result type.
- Follow nearby TypeScript conventions. Update English and Vietnamese keys together in `src/i18n/locales`. For UI work, follow the [mobile-first rule](.cursor/rules/mobile-first-design.mdc) and verify affected flows at phone widths.

## Preserve these invariants

- Players have shared identities. Membership, seasons, ratings and Pickle wallets are league-scoped. Season rosters and live state have their own scope, and multiple leagues can have active seasons.
- Client checks guide the UI. RLS and RPCs enforce authorization and ownership. Admin checks use protected `app_metadata.role`. Treat `.env.local` as secret and keep privileged credentials out of client code and `VITE_*` variables.
- Result updates and rebuilds share league-scoped TrueSkill replay. Preserve result timestamps on correction, exclude forfeits from rated activity, and preserve atomic revision checks. Ranked RP, squad standings and Pickle points are distinct.
- League and standalone Team Duel have different flows. Keep saved schedules, frozen rosters and completed season records stable. Apply the specific domain rules in the map before changing results, scheduling, archiving or prizes.

## Verify the affected behavior

- Use Node 24.15+ (24.x), `npm ci` and `npm run dev`. See [local setup](README.md#local-setup). Activate Python 3.12 or set `DUEL_CPSAT_PYTHON` for solver work.
- Run the nearest test with `npm test -- <path-or-filter>`. Use `npm run test:ratings` for rating replay or standings changes and `npm run test:duel` for Fast solver changes.
- Search known SQL object names in `supabase/migrations` and run `npm run test:database -- <fixture.sql>`. Use the [database contract skill](.agents/skills/sdsap-database-contract/SKILL.md) to trace effective schemas, permissions or RPC contracts.
- Widen checks for shared behavior or release changes with `npm run lint`, `npm run typecheck`, `npm run build` or the full SQL suite as applicable. Use disposable fixtures or a test project. Production data changes, migrations, deployments, commits and pushes require authorization.

## Keep context and delegation small

- Scope `rg` or `git ls-files` to likely directories, cap broad output and read relevant lines. Skip dependencies, build output, `artifacts.local`, `.codex-attachments`, media, lockfiles and long historical migrations by default.
- Load skills on demand and reuse valid findings. Summarize checks and actionable failures. On handoff retain key paths, decisions and blockers.
- Work solo by default. Delegate when isolation, independent verification, specialist reasoning or parallel work justifies the total token cost. Use up to three children, one level deep. Give each a distinct scope and the necessary context. Keep exploration read-only and ask for concise findings with paths, evidence, risk and next action. Stop when evidence is sufficient.
- Use low reasoning for small edits, low to medium for routine work, medium to high for debugging, and high for architecture, ranking, authorization or data integrity. Use a lighter model for bounded discovery or log triage when available. Prefer commands for deterministic checks.
