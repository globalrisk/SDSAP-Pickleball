# Tournament day validation

Keep the four changes together. Use a disposable league or the read-only fixture preview. The preview runs with `node scripts/test-support/player-ux-preview.mjs` at `http://127.0.0.1:5201/leagues/demo`. It includes 80 players, a live court and an archived season. Its scores and names are synthetic. Use the normal test project to verify authenticated writes, live updates and settlement. Use a fresh browser profile per participant and set the preferred language before starting.

## Moderated session

Recruit five regular players, prioritizing anyone who reported navigation issues. Give each a player identity with a result and a confirmed court. Record an unaided success only if the player reaches the correct information without hints. Record tap counts separately from typing. Note confusion, including any mistaken assumptions about flexible ordering.

| Ask the player | P1 | P2 | P3 | P4 | P5 | Unaided |
| --- | --- | --- | --- | --- | --- | --- |
| Which match are you playing next? | | | | | | |
| Where should you go to play? | | | | | | |
| What was your last result? | | | | | | |
| Find another player's schedule. | | | | | | |
| Return to your own schedule. | | | | | | |
| Where does your team stand? | | | | | | |
| Find the individual rankings. | | | | | | |

Require at least four unaided successes on **each** task. Fix recurring problems and retest before approval.

## Release gates

- [ ] Verify English and Vietnamese on real phones, including touch scrolling, keyboard and screen reader behavior.
- [ ] Verify real fixture updates and permissions on a test project across all three formats. Check historical records, account switching, admin setup and guard prompts.
- [ ] Check wallet and offer links against the linked account while viewing someone else.
- [ ] Record player results above and resolve recurring issues.
- [ ] Confirm full CI and preview review on the final revision.
- [ ] Record the current production deployment and revision for rollback. Confirm it can be restored.
- [ ] Obtain release authorization before merging and deploying together.
- [ ] During the first tournament review error reports and player feedback. Restore the previous deployment if critical navigation, results or permissions regress.
