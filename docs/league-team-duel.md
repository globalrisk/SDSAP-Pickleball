# League Team Duel

Team Duel is a rated league season format for 8, 10, 12, 14, or 16 selected players. Two equal squads earn one squad point per game win; individual ratings use the four actual participants. With 16 players, the two squads of eight play 28 doubles matches over seven rounds. The standalone `/team-duel` tool retains its separate, unrated scheduling rules.

## Flexible drafts

League Team Duel, Free Style and round-robin balancing use the shared TrueSkill estimate. The browser, Python solver and database validators read `public.balancing_players` so a change in skill or uncertainty from another league invalidates stale previews. Membership and partnership history stay local to the league. Generated fixtures remain frozen. The separate local estimate continues to determine RP.

**Generate Teams and Matches** uses CP-SAT to compare squad splits and show a single verified schedule. The strongest player anchors squad A. Ratings descending, then player IDs, determine squad ranks. **Shuffle Squads** looks for a different valid split, preferring unseen splits with similar total ratings. It keeps the current preview if it finds no alternative or is cancelled.

**Maximum match win probability (%)** is an editable hard ceiling, defaulting to **65%**. A value of 65 requires every match to remain within 65/35. New drafts default to at most **2 games with the same partner** and **3 against the same opponent**. CP-SAT searches, client result validation, and database save/generate validation all enforce the selected ceiling using current ratings. Changing the percentage invalidates old previews; the selected value is saved with the plan. Older plans without a percentage use 65% when saved or generated again. Existing fixtures are not re-rated or rewritten by this rule.

**Maximum ranking-point difference** defaults to **No limit**. Choose **Set limit** to reveal a nonnegative whole-number input, initially **400**. Every match must satisfy `highest rating − lowest rating ≤ limit` across all four participants, using current, unrounded shared ratings. Zero permits only identical ratings. Server prefilters, CP-SAT candidates and warm starts, client decoding, and database saves/generation all enforce the cap. It is saved with the plan, appears in limit summaries, and is never relaxed automatically. Changing it clears previews and feasibility proofs. Older plans without the field use No limit.

A roster-wide impossibility message requires proving every split infeasible (35 splits for eight players and 6,435 for sixteen). An unfinished check reports how many splits have been ruled out and offers **Continue checking conditions**. Later requests skip only proven failures and retry unresolved splits with more time. An exhaustive shuffle result can prove that only the current split is valid. Changed roster, ratings, history, or settings invalidate previews and proofs. Identical background refetches preserve previews. Cancel or leaving the page aborts unfinished searches.

The prefilter rejects splits with too few distinct legal matches, insufficient partner or opponent capacity, shared capacity bottlenecks, or season-win bounds that cannot reach 45–55%. The roster-wide prefilter gets up to five seconds. Any remaining splits receive the same checks before a solve. Counting the distinct pairs available in legal matchups gives a safe upper bound for ranking candidates before solving them.

Each search has one shared four-minute budget. Generation screens splits with short solves for up to one minute. It then refines the three strongest verified splits and the most promising unresolved split, using verified schedules as hints. If the first pass found no valid schedule, it retries unresolved splits with longer solves. Shuffle refines the first verified alternate split within the same total budget. Interactive solves use one thread and disable presolve. The stream allows up to 280 seconds including context loading and final checks, within the function’s configured 300 seconds.

`api/duel-solve.py` runs alongside Vite on Vercel, using `server/duel_service.py` and `server/duel_solver.py`. It verifies Supabase authentication and administrator access, loads authoritative roster/ratings/history, rejects generated seasons and stale snapshots, and never writes fixtures. Existing `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` also configure Python; server-only `SUPABASE_URL`/`SUPABASE_ANON_KEY` can override them. No service-role key is required. Python dependencies are pinned by `.python-version`, `pyproject.toml`, and `requirements.txt`. Real files/functions resolve before the SPA fallback; unknown API routes remain 404.

For local development, create the Python environment as described in `scripts/experiments/duel-cpsat/README.md`, set `DUEL_CPSAT_PYTHON` to its interpreter, run `npm run dev:solver`, then `npm run dev` in another terminal. Vite proxies the API to loopback port 8001. Run Python checks with `python -m unittest server.test_duel_service server.test_duel_prefilter` and `python -m unittest discover -s scripts/experiments/duel-cpsat -p test_solver.py`. The browser check below always exercises CP-SAT against a disposable database; set `DUEL_CPSAT_PYTHON` to the solver interpreter.

In **Setup → Teams & fixtures**, choose maximum total games with the same partner and maximum total games against the same individual opponent. They default to **2** and **3**, respectively. Limits count all meetings, rather than additional repeats, within this season. Each accepts an integer from one through games per player, or **No limit**. Opponent limit one is disabled because equal participation requires more encounters. Impossible combinations produce an explanation without relaxing limits.

The same four players may appear together in only one fixture per season, regardless of player order, squad side or partnership assignment. This hard rule applies in CP-SAT search, structural warm starts, client validation, plan saves and a unique database index on actual Team Duel fixtures. Individual partners or opponents may still meet up to the configured limits in different four-player groups.

New drafts have no tiers and no compulsory partner or opponent coverage. Squads of `n` give everyone `n − 1` games, with `n(n − 1)/2` fixtures total. Rounds never double-book players. Even squads have `n − 1` rounds; odd squads have `n` rounds and one bye per player.

Every candidate satisfies the hard **55/45 season limit**: neither squad exceeds a 55% chance of an outright season win, conditional on an outright winner. Joint champions are excluded from this comparison and shown separately. The existing TrueSkill prediction includes rating uncertainty. Season forecasts assume independent game outcomes. **40/60 is a match-quality target**, not a hard limit; cards disclose games outside it.

The single scheduling objective maximizes distinct partner and opponent pairs, counted equally. Ties favor the highest minimum number of people any player shares the court with, fewer concentrated repeats, closer games, and less repeated partnership history. Match ceilings, season checks, and worst-match ranking use unrounded probabilities. Mean-imbalance ranking uses one-millionth precision. **Maximum pair coverage proved** appears when safe bounds or solver proofs establish the maximum across eligible splits, or within the displayed split after shuffling. **Best found within the search time** appears when maximum coverage remains unresolved.

History covers the three immediately preceding league seasons, ordered by start date and ID; empty seasons still occupy a place. Completed round-robin and duel match snapshots identify actual partners; older round-robin matches use their two-player team. Scheduled games and forfeits are excluded. Each pair counts once per previous season.

Cards show worst and mean favorite probability, games within 40/60, opponent and partner pair coverage, the range of distinct partners per player, meeting maxima, hardest player's workload, season chances, and expected squad wins. Details show every lineup/probability, per-player games, expected wins, difficulty and distinct partners and opponents, partner/opponent count matrices, missing opponents, and rest. A separate ordering pass minimizes back-to-back appearances on one court without changing matchups.

## Saving and rollout

**Save draft** persists settings, squads, and the exact schedule. Reload restores a current draft when its inputs match. **Create Matches** saves and generates the preview atomically. An unplayed draft from a retired scheduling objective or engine requires a fresh preview. Its names, colors, and limits are carried into the new preview. Historical generated plans remain readable for result corrections.

Apply `supabase/migrations/20261118024352_require_variety_duel_drafts.sql` **before deploying the updated server and frontend together**. The migration requires the current `variety` objective when saving a draft or creating fixtures. Database validation checks roster, equal participation, rounds, caps, authoritative ratings, TrueSkill season chances, rating snapshot, and expected plan hash under existing locks. Failures roll back the transaction.

Apply the `support_16_player_flexible_duels` migration before deploying 16-player scheduling. It allows eight ranks per squad in flexible seasons and lets completed eight-player squads receive Pickle awards.

Generated seasons retain their schedule mode and planned lineups. Legacy tier-matched and mirror schedules remain valid, including result corrections and rating replay. The former tier planner remains in compatibility paths; new editable fixture-free drafts use flexible planning. Existing fixtures are never automatically replaced and the current season is never rebuilt automatically.

Active-season administrators can rename squads without changing membership, fixtures, results, or ratings. Archived seasons remain read-only. **Clear unplayed fixtures** requires confirmation, exact reviewed fixture IDs, no recorded results or forfeits, no game on court, and no linked rating history. It atomically clears fixtures and invalidates the plan, preserving season, roster, squads, ratings, and other seasons. Search/save a fresh plan before regeneration. Advanced fixture deletion also invalidates plans through existing snapshot guards.

## Results and forecasts

Administrators can use **Replace player** on **Matches** or **Live**, including fixtures under **Waiting for players**. An active squadmate can stand in for one scheduled game while it is off court. Use **Return to available** to edit the lineup of a game sent to court early. The same control can restore the planned player. Changing the lineup voids that match’s open and accepted offers and releases reserved stakes. Betting stays closed once a game has gone on court. Apply the `allow_requeued_duel_player_replacement` migration before deploying the frontend.

Standard results require at least 11 points and a two-point margin. Forfeits award a squad point without changing ratings. All games continue after a squad clinches victory. Equal final game wins mean joint champions without a deciding game or point-differential tiebreak.

Dashboard and Matches forecast scheduled games from their current lineups and player ratings. Recorded wins and forfeits become fixed outcomes. Missing ratings or incomplete lineups make the forecast unavailable; games are never silently omitted. It assumes independent outcomes and does not model correlated form or partnership chemistry. After play starts, forecasts can exceed 55/45; the guardrail applies when selecting and generating drafts.

## Verification

Run `npm test`, `npm run test:database`, `npm run lint`, and `npm run build`. Flexible tests cover all roster sizes, an eight-player regression with a maximum of 28 distinct pairs, shuffle, caps, exact save/reload/generation, permissions, stale rollback, authoritative probability agreement, and compatibility with previously generated fixtures.

Run `npm run benchmark:duel -- --python <interpreter> --case even-8-partner-once` for an offline CP-SAT smoke benchmark, or omit `--case` for the full set. The former exhaustive benchmark command now invokes the CP-SAT runner. Historical exhaustive code exists only in test fixtures for independent comparisons and is not imported by the application.

Run `node scripts/test-support/flexible-duel-browser-check.mjs` with Playwright and Chrome installed. Set `CODEX_BROWSER_PACKAGES` to a separate runtime's node_modules directory if necessary. It starts a disposable local database and Vite and exercises the real Python solver, a single preview, squad shuffling, ranking-point caps, draft refresh and reload, fixture confirmation, stale rejection, English and Vietnamese, and mobile layout. Screenshots go beneath ignored `artifacts.local/flexible-duel/`.

## Generator regression checks

With the Python solver requirements installed, run:

```sh
npm run test:duel
python scripts/experiments/duel-cpsat/search_benchmark.py --seconds 30
```

The tests check the supported 8–16 player rosters, participation, unique matchups,
complete rounds, season balance, the requested probability and repeat limits,
and two-game fixtures. They also exercise infeasibility proofs, timeout behavior,
streamed previews, and the schedule returned with a recommended cap. The separate
benchmark uses fixed rating inputs and prints the same JSON metrics as production.
Compare timing on the same machine with the same search budget. Solver search times
vary across machines, so the regression suite checks schedule quality and correctness.

The local Chromium workflow uses disposable Supabase data and the deployed solver
handler. With Playwright and Chromium available, run:

```sh
node scripts/test-support/flexible-duel-browser-check.mjs
```

## Production monitoring

After deploying the solver, open the SDSAP Pickleball project’s Vercel **Runtime
Logs**. Select **Production** and search for `duel_search` on `/api/duel-solve`.
Each finished request emits a JSON record with timings and its outcome. Records
use aggregate probabilities and counts. They contain no player names, IDs,
individual ratings, credentials, or lineups.

- Compare median and 95th percentile `firstPreviewMs` and `requestMs` separately
  for each `rosterSize` and `mode`. These measure time on the server.
  `contextMs` measures the time before search starts, including data loading.
- Track `unknown`, `timeout`, and `error` rates separately from `infeasible`.
  Check Vercel function errors as well for requests the platform terminates.
  A `disconnected` request may be someone choosing **Use this schedule** or
  cancelling early.
- Compare `quality.worstFavoritePct`, `quality.decisiveSeasonFavoritePct`, and
  the partner/opponent coverage counts with prior releases. For search results,
  check the requested `capPct`. For recommendations, check `recommendedCapPct`.
  Use `qualitySource` to separate final results, recommendations and previews.
- Check `balanceStatus` when comparing recommendations. A `proved` record has
  the lowest feasible cap at the app’s precision. A `feasible` record includes a
  valid schedule and leaves open the possibility of a tighter cap.

Verify the first release by generating a preview and running **Find best
achievable balance** in a disposable season, then checking both records in the
logs. Reviewing a preview requires no save or fixture creation.
