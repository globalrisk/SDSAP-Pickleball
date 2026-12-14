# AI-assisted development audit

## Findings and priorities

Baseline `c6b3a9e` had 464 tracked files, including 293 under `src` and 87 SQL migrations. The primary discovery document was a 26.6 kB README. The repository had no tracked AGENTS.md, project skills, custom agents or GitHub Actions workflows. The existing Codex configuration connected Supabase and Vercel, and Cursor loaded one mobile-first rule.

The app already shares TrueSkill replay between [result writes](../src/lib/api.ts) and [maintenance](../scripts/recompute-ratings.ts). [Historical ratings](../src/lib/historicalRatings.ts) serve pre-match views, [ranked RP](../src/lib/ranked.ts) serves the ladder, and [Pickle award and wallet SQL](../supabase/migrations) handles transactions. The standalone, tier-matched and Flexible Duel paths have distinct callers and historical compatibility tests. The Glicko-named migrations are part of the upgrade history. The audit found no dead production path safe to remove on this evidence. Tracked solver skeletons and test snapshots have consumers. Routine discovery can skip assets, generated output, lockfiles and historic migration details.

Effort, expected token impact, maintainability benefit and regression risk below are qualitative estimates.

| Priority | Evidence and decision | Token impact | Effort / maintenance / risk |
| --- | --- | --- | --- |
| 1 | Add a lean [AGENTS.md](../AGENTS.md) and a [map](repository-map.md). Existing rules and operational detail were spread over the README, source, SQL and the Cursor rule. Route to those references by task. | High | Low / high / low |
| 2 | Add focused ratings, TypeScript and SQL checks plus local catalog inspection. The SQL command previously ran all 16 assertions and effective schema inspection required tracing migrations or opening a database. Fix the outdated Node prerequisite and a stale Ranked assertion. | High | Low / high / low |
| 3 | Reuse the solver interpreter setting and add two on-demand workflows. Existing solver docs and scripts described several entry points, while `test:duel` always invoked bare `python`. SQL and Team Duel have recurring cross-layer checks. | Medium to high | Low / high / low |
| 4 | Cap optional delegation and add one independent integrity reviewer for changes crossing SQL and competition state. Use the native explorer for bounded discovery and scripts for test execution. The reviewer earns its overhead when the caller and authority boundary can be checked independently. | Conditional | Low / medium / low |
| 5 | Add repeatable task-level benchmarking. Cost data for the full task and its agents was unavailable for this comparison. | High for future decisions | Low / medium / low |
| 6 | Extract genuine feature boundaries from [Setup.tsx](../src/pages/Setup.tsx) and [api.ts](../src/lib/api.ts) with approval. Setup coordinates roster edits, teams, prizes, league settings and season actions. The API file combines profile assembly, match mutation/replay, and team and season operations. | High for those areas | Medium to high / high / medium to high |
| 7 | Add an approved test-project release gate after measuring the existing local workflow. The PGlite suite stubs hosted auth/storage plumbing. The Vite build also reports a 1.71 MB minified entry chunk. | Medium | Medium / medium / medium |

## Changes that need approval

1. **Separate Setup section ownership.** Extract a single section, starting with league settings, with its own query and mutation wiring. Keep section navigation, dirty roster prompts and shared invalidation in Setup initially. Verify phone layouts and archived-season behavior before extracting additional sections.
2. **Make the profile read boundary explicit.** Move the profile read and derived-stat assembly out of `api.ts` behind its existing signature and retain an export for existing callers. Preserve match snapshot and pre-game rating semantics, pagination, query keys and league filters. Cover old rows and auth scope before considering any split of the atomic match-write path.
3. **Check release behavior in an authorized test project.** Add a hosted smoke test for Auth, avatar storage, Realtime and `/api/duel-solve`. Assess route-level code splitting as its own change once a browser baseline exists. Generated Supabase client types are a later pilot for RPC drift. Keep domain view models and SQL history canonical until that pilot demonstrates value.

The project runs solo by default. Its custom reviewer is read-only by instruction and inherits the parent's sandbox and model. The configuration caps three concurrent children and limits delegation to one level. The same task should use built-in exploration or a deterministic command whenever that provides the evidence. [Codex subagent configuration](https://learn.chatgpt.com/docs/agent-configuration/subagents)

## Benchmark total tokens per successful task

Run each task at least three times with each setup. Use fresh isolated checkouts of the same application snapshot, the same fixtures, prompt, Codex version, model, reasoning, permissions and time budget. Apply the context and tooling changes to the candidate only. Alternate the setups to limit ordering effects and label cache conditions. Keep any injected bug identical in both setups. Keep prompts and evaluation checks stable, and keep benchmark traces in ignored local storage.

| Task given to the agent | Acceptance check |
| --- | --- |
| Make the Matches page fixture label easier to scan on phones. | Check both locales, 360 px and 390 px layouts, and the focused match component test. |
| Diagnose and fix an injected wrong key for a Ranked honor. | Restore the label and verify the ranked UI test. |
| In a synthetic checkout, expose the ranked placement threshold without changing its value. | Verify the ladder and display agree, and the ranked and rating regression tests pass. |
| In a test project, propose a read-only profile RPC field and implement it in disposable SQL with a matching client type. | Check the returned shape, unchanged permissions and the fixture and API tests. |
| Investigate why a Flexible Duel draft can become stale between preview and generation. | Cite the TypeScript, solver and SQL boundaries and identify an existing test that exercises stale rollback. |

Use `codex exec --json` for CLI runs and retain the JSONL locally. Read usage from completed turns and use the trace to count tool calls, distinct files inspected and repeated reads when observable. Record elapsed time, correctness and regression results. Capture failed attempts too. Each model's reported input and output counts enter the total once. Record cached input and reasoning output as subtotals where exposed. Include child usage once, using per-agent telemetry when the parent total excludes it. Mark missing usage or file visibility as unavailable. Compare aggregate input plus output spent on all attempts divided by successful completions, alongside success rate and time. Avoid comparing incomplete aggregates as though both covered every agent. [Codex JSONL usage events](https://learn.chatgpt.com/docs/non-interactive-mode#make-output-machine-readable)

## Measurements from this change

- On Node 24.16.0, baseline Vitest passed 526/527 tests in 81.64 s. After correcting the stale Ranked assertion, it passed 527/527 in 80.81 s. These are individual run durations, with different concurrent workloads. The new ratings command passed 38 tests across eight files.
- All 16 SQL fixtures passed before and after the change. Across three local runs per command, the median was 3.41 s for the full suite and 1.76 s for `ranked_seasons.sql`. Both modes replay the working-tree migrations. The commands cover different assertions. The catalog check returned columns and RLS for `public.ranked_seasons` and the signature for `public.manage_ranked_season`.
- Baseline and final lint and build succeeded with four Fast Refresh warnings and the existing Vite chunk-size warning. The final isolated Duel check passed 47 Python tests and 36 Vitest tests. An earlier concurrent run failed one solver test with a 0.5 s cap.
- Codex CLI 0.177.4 accepted the agent settings in strict startup validation. Both skill manifests and their relative references passed local checks. Windows sandbox permissions blocked the live app-server discovery probe.

### Controlled token benchmark

Eighteen fresh Codex CLI sessions ran three repetitions of each task under each setup. Both setups used the same source snapshot, prompts, model (`gpt-6.2-sol`), low reasoning, permissions and independent checks. The guided setup added the repository instructions, map, skills and targeted commands. All 18 passed. The mobile checks covered 360, 390 and 768 px in headless Chrome. Rating tests reproduced and verified a seeded six-day grace-period bug. SQL checks exercised valid and invalid JSON, verified grants and replayed the entire fixture suite in disposable PostgreSQL.

| Task | Total tokens per success, baseline → guided | Uncached input plus output, baseline → guided |
| --- | ---: | ---: |
| Stack the match card labels on phones | 83,506 → 108,546 (+30.0%) | 31,240 → 34,092 (+9.1%) |
| Fix the TrueSkill inactivity grace period | 74,529 → 82,036 (+10.1%) | 23,926 → 27,380 (+14.4%) |
| Add a ranked-season SQL constraint | 111,243 → 94,879 (−14.7%) | 30,261 → 21,535 (−28.8%) |
| Combined | 89,759 → 95,154 (+6.0%) | 28,476 → 27,669 (−2.8%) |

SQL benefited most. All three baseline SQL runs assembled a disposable database probe. Two guided runs reused `npm run test:database -- ranked_seasons.sql` and one used an inline probe. Guided mobile runs read the map and averaged 26,046 characters of shell output, versus 6,717 in the baseline. For small changes with a known owner, start with the file and adjacent test. Consult the map when ownership is unclear and use the database skill when checking an unfamiliar SQL contract. These small tasks compare the guidance and tooling as a bundle. The effects of individual files, commands and model settings remain unmeasured.

The measured runs used 1,664,215 total tokens, including 1,158,912 cached input tokens. Setup probes and an excluded pilot used another 1,111,030 reported tokens. The pilot had an empty Git history in its copies, which made ordinary status commands list the entire staged tree. The final benchmark used local clones at the existing commit and checked the starting status before each run. Rates for cached reads, uncached reads and generated output differ. The two token columns are usage measures.

The [updated project instructions](../AGENTS.md#start-with-the-affected-code) start known tasks at the affected code and its nearest test. The map is a lookup for unfamiliar or cross-module work. Known SQL objects start with an exact-name search and a named fixture. The database contract skill covers schema, permission and RPC investigation. The targeted smoke check initially discovered 66 files through the saved benchmark copies. [Vitest discovery](../vite.config.ts) now excludes `artifacts.local`. Token impact for this revision is unmeasured.
