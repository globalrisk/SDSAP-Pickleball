# Free Style scheduling benchmark

New Free Style previews start with a 60% favorite ceiling. Organizers can edit or clear it. The four-player rating spread is optional. There is no round limit. A schedule with more distinct teammate and opponent pairs takes priority over a shorter one. The solver then limits repeated encounters, packs courts, reduces streaks, considers recent partnerships and favors closer games.

## Round ordering alone

On 12 previously generated previews across three historical roster sizes, reordering complete rounds reduced overlapping two-round rests from 378 to 243 and three-game runs from 182 to 44. Three-round rests fell from 161 to 31 and four-game runs from 84 to 1. Matchups, appearances and court use stayed identical. Each count is a player-window, so resting three rounds contributes two back-to-back rests. These are scheduled rounds, not measured waiting times.

## Full solver comparison

Compared with revision `526d927`, using the same private, anonymized pre-session TrueSkill snapshots, last three sessions of partnership history, 60% cap and four-second search budget per run. Seeds 45, 46 and 47 were each used for both solvers on each configuration. The nine previews per solver include 159 scheduled matches in total. Counts of distinct pairs are summed across previews.

| Players | Courts | Games | Partner limit | Opponent limit |
| ---: | ---: | ---: | ---: | ---: |
| 9 | 1 | 9 | Off | Off |
| 12 | 2 | 21 | 2 | 2 |
| 13 | 2 | 23 | 1 | 2 |

| Measure | Original | Revised |
| --- | ---: | ---: |
| Distinct teammate pairs | 288 | 292 |
| Distinct opponent pairs | 427 | 430 |
| Two-round rests | 229 | 124 |
| Three-game runs | 152 | 39 |
| Rounds | 103 | 102 |
| Occupied court slots | 88.8% | 89.8% |
| Mean predicted favorite | 55.39% | 55.23% |
| Favorites above 60% | 0 | 0 |
| Mean generation time | 3.86 s | 3.94 s |

All plans kept appearances within one game. The 13-player run for seed 46 lost two distinct opponent pairs (59 to 57). Results vary under time limits and parallel CP-SAT search. The aggregate improvements are empirical, not per-run guarantees. The short-deadline seed budget was adjusted after this comparison. No completed results were simulated or changed.

## Infeasibility

The recommendation pass runs only when the request is infeasible. It looks for a valid selection of distinct games with equal playing time, preferring to relax the fewest limits. A selection can always be scheduled one game per round. Recommendations can therefore require additional rounds. The organizer must apply the suggested bundle and regenerate a preview. A timeout does not prove that the requested settings are impossible.

Run the solver and UI checks with `npm run test:duel` (set `DUEL_CPSAT_PYTHON` to the solver environment) and `npm test -- mixer`. The historical fixtures and identifiers are excluded from the repository.
