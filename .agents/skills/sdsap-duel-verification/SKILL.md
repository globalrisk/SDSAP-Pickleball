---
name: sdsap-duel-verification
description: Verify SDSAP League Team Duel changes to Fast drafts, CP-SAT, fixture generation or saved schedules that cross TypeScript, Python or SQL.
---

# Verify a League Team Duel change

1. Use [the Team Duel workflow](../../../docs/league-team-duel.md) to identify the draft, save/reload, generation or result path. Confirm whether the request touches Flexible/CP-SAT or tier-matched scheduling before using solver tests.
2. For Fast changes, run `npm run test:duel` with the project's Python 3.12 and OR-Tools environment. Use an affected fixture size and partner/opponent constraints for an offline smoke benchmark when solver behavior or performance changes.
3. For save or generation contracts, run `npm run test:database -- league_team_duel.sql` and the relevant cases of `src/lib/flexibleDuelIntegration.test.ts`. Check roster membership, round conflicts, meeting limits, game counts, and exact preview-to-save agreement where applicable.
4. Exercise generator UI changes using the disposable browser check linked under [generator regression checks](../../../docs/league-team-duel.md#generator-regression-checks). Report solver availability, validation failures and any hosted-only verification gap.
