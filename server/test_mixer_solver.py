import random
import time
import unittest
from collections import Counter
from itertools import product
from math import ceil
from unittest.mock import patch

from ortools.sat.python import cp_model

from server.mixer_service import generate, load_context
from server.mixer_solver import Game, order_rounds, refine, run, schedule_score, solve, streak_score
from server.solver_common import ApiError
from server.test_duel_service import Reader


class MixerReader(Reader):
    def request(self, path, query=None, body=None):
        result = super().request(path, query, body)
        if path == "/rest/v1/seasons":
            result[0]["format"] = "mixer"
        return result

    def preview(self, **settings):
        return self.body(rosterIds=self.ids, settings={"courtCount": 2, "matchCount": 8, **settings})


class MixerTest(unittest.TestCase):
    def schedule(self, n, games, seconds=.25, **limits):
        roster = list(range(n))
        pool = {p: {"rating": 1500, "rating_deviation": 90} for p in roster}
        settings = {"matchCount": games, "courtCount": n // 4, **limits}
        result = solve(roster, pool, settings, {}, seed=17, deadline=time.perf_counter() + seconds)
        self.assertIn(result["status"], ("OPTIMAL", "FEASIBLE"))
        self.assertEqual(len(result["games"]), games)
        self.assertEqual([game["id"] for game in result["games"]], list(range(1, games + 1)))
        matchups = {frozenset((frozenset(game["homePoolPlayerIds"]), frozenset(game["awayPoolPlayerIds"])))
                    for game in result["games"]}
        self.assertEqual(len(matchups), games)
        plays, occupied, courts = Counter(), set(), Counter()
        partners, opponents = Counter(), Counter()
        for game in result["games"]:
            home, away = game["homePoolPlayerIds"], game["awayPoolPlayerIds"]
            self.assertEqual(len(set(home + away)), 4)
            for player in home + away:
                self.assertIn(player, roster)
                key = game["round"], player
                self.assertNotIn(key, occupied)
                occupied.add(key)
                plays[player] += 1
            partners.update((frozenset(home), frozenset(away)))
            opponents.update(frozenset(pair) for pair in product(home, away))
            courts[game["round"]] += 1
        self.assertLessEqual(max(courts.values()), n // 4)
        self.assertLessEqual(max(partners.values()), limits.get("maxPartnerMeetings", 12))
        self.assertLessEqual(max(opponents.values()), limits.get("maxOpponentMeetings", 12))
        self.assertEqual(set(courts), set(range(1, len(courts) + 1)))
        base, extra = divmod(4 * games, n)
        self.assertEqual(sorted(plays.values()), [base] * (n - extra) + [base + 1] * extra)

        return courts

    def test_cannot_repeat_when_only_six_matchups_fit(self):
        roster = list(range(8))
        pool = {p: {"rating": 1500 if p < 4 else 1800, "rating_deviation": 90} for p in roster}
        settings = {"matchCount": 8, "courtCount": 2, "maxRatingDifference": 0}
        result = solve(roster, pool, settings, {}, seed=1, deadline=time.perf_counter() + 1)
        self.assertEqual(result, {"status": "INFEASIBLE", "games": []})

    def test_rest_order_preserves_games_and_improves_overlapping_windows(self):
        def game(ids):
            return Game(tuple(ids[:2]), tuple(ids[2:]), 0, 0)

        slots = [[game(ids)] for ids in ("0123", "0213", "0312", "4567", "4657", "4756")]
        self.assertEqual(streak_score(slots)[3:], (16, 8, 8, 0))
        self.assertEqual(order_rounds(slots, 5, 0), slots)
        reordered = order_rounds(slots, 5, time.perf_counter() + 1)
        self.assertCountEqual(reordered, slots)
        self.assertEqual(streak_score(reordered)[0], 0)

    def test_verified_combined_relaxation(self):
        reader = MixerReader()
        reader.ratings[0] = 1900
        context = load_context(reader.preview(maxOpponentMeetings=1, maxMatchProbability=.5), "token", reader)
        result = generate(context, time.perf_counter() + 3)
        changes = result["suggestions"]
        self.assertEqual(changes["maxOpponentMeetings"], 2)
        self.assertGreater(changes["maxMatchProbability"], .5)
        self.assertEqual(context["settings"]["maxMatchProbability"], .5)
        updated = {**context, "settings": {**context["settings"], **changes}}
        self.assertEqual(len(generate(updated, time.perf_counter() + 2)["games"]), 8)

    def test_variety_then_courts_then_balance(self):
        def game(ids, imbalance=0):
            return Game(tuple(ids[:2]), tuple(ids[2:]), imbalance, 0)

        compact = [[game("0123"), game("4567")], [game("0213"), game("4657")]]
        # Every two of these games share a player, so they need four rounds.
        varied = [game("0123"), game("0456", .2), game("1247"), game("3756")]
        balanced = game("0546")
        options = [g for slot in compact for g in slot] + varied[1:] + [balanced]
        result, proven = refine(list("01234567"), {"matchCount": 4, "courtCount": 2},
                                options, compact, time.perf_counter() + 2, 1)
        self.assertTrue(proven)
        self.assertLess(schedule_score([[g] for g in varied]), schedule_score(compact))
        self.assertEqual(len(result), 4)
        self.assertIn(balanced, [g for slot in result for g in slot])
        self.assertLess(schedule_score(compact), schedule_score([[g] for slot in compact for g in slot]))

    def test_full_courts_allow_back_to_back_games(self):
        self.assertEqual(self.schedule(8, 12, 1), Counter({r: 2 for r in range(1, 7)}))
        self.assertCountEqual(self.schedule(10, 7, 1).values(), [2, 2, 2, 1])

    def test_roster_bounds_and_fractional_distribution(self):
        for n in range(5, 17):
            for count in (ceil(n / 4), 3 * n):
                with self.subTest(n=n, count=count):
                    self.schedule(n, count, seconds=1 if n >= 14 else .5)
        self.schedule(11, 15)

    def test_strict_caps_and_evenly_rated_boundary(self):
        self.schedule(5, 5, 2, maxPartnerMeetings=1, maxOpponentMeetings=2,
                      maxMatchProbability=.5, maxRatingDifference=0)

    def test_full_courts_and_partner_rotation_with_mixed_ratings(self):
        # Exact probability minimization repeated the same pair in all 12 games.
        rng = random.Random(13)
        ids = list(range(16))
        pool = {p: {"rating": rng.randint(900, 1800), "rating_deviation": rng.randint(65, 125)}
                for p in ids}
        settings = {"courtCount": 4, "matchCount": 48}
        result = solve(ids, pool, settings, {}, seed=1, deadline=time.perf_counter() + 2)
        self.assertEqual(len(result["games"]), 48)
        partners = Counter()
        for game in result["games"]:
            home, away = game["homePoolPlayerIds"], game["awayPoolPlayerIds"]
            partners.update((frozenset(home), frozenset(away)))
        self.assertEqual(max(game["round"] for game in result["games"]), 12)
        self.assertLess(max(partners.values()), 12)

    def test_admin_league_and_roster_snapshot(self):
        reader = MixerReader()
        body = reader.preview()
        with self.assertRaisesRegex(ApiError, "SOLVER_SEASON_UNAVAILABLE"):
            load_context(body, "token", Reader())
        with self.assertRaisesRegex(ApiError, "SOLVER_INVALID_REQUEST"):
            load_context({**body, "leagueId": reader.season}, "token", reader)
        with self.assertRaisesRegex(ApiError, "MIXER_STALE_DRAFT"):
            load_context({**body, "rosterIds": reader.ids[:-1]}, "token", reader)
        with self.assertRaisesRegex(ApiError, "MIXER_STALE_DRAFT"):
            load_context({**body, "revision": 0}, "token", reader)
        reader.admin = False
        with self.assertRaisesRegex(ApiError, "SOLVER_FORBIDDEN"):
            load_context(body, "token", reader)

    def test_reject_invalid_limits(self):
        reader = MixerReader()
        for invalid in ({"matchCount": 1}, {"matchCount": 25}, {"courtCount": 3},
                        {"maxPartnerMeetings": False}, {"maxMatchProbability": .45},
                        {"maxOpponentMeetings": 0}, {"maxRatingDifference": float("nan")}):
            with self.assertRaisesRegex(ApiError, "SOLVER_INVALID_LIMITS"):
                load_context(reader.preview(**invalid), "token", reader)

    def test_timeout_and_concurrent_edit(self):
        reader = MixerReader()
        context = load_context(reader.preview(), "token", reader)
        self.assertEqual(generate(context, time.perf_counter()), {"status": "UNKNOWN", "games": []})
        def stop_at_refinement(model, deadline, seed, *, first_solution=False):
            if first_solution:
                return run(model, deadline, seed, first_solution=True)
            return cp_model.UNKNOWN, None

        with patch("server.mixer_solver.run", side_effect=stop_at_refinement):
            result = generate(context, time.perf_counter() + 1)
            self.assertEqual(result["status"], "FEASIBLE")
            self.assertEqual(len(result["games"]), 8)
        reader.ids.pop()
        with self.assertRaisesRegex(ApiError, "MIXER_STALE_DRAFT"):
            generate(context, time.perf_counter())

    def test_infeasibility_suggests_changes_without_relaxing(self):
        reader = MixerReader()
        context = load_context(reader.preview(maxOpponentMeetings=1), "token", reader)
        result = generate(context, time.perf_counter() + 2)
        self.assertEqual(result, {"status": "INFEASIBLE", "games": [], "suggestions": {"maxOpponentMeetings": 2}})
        self.assertEqual(context["settings"]["maxOpponentMeetings"], 1)
        reader.ratings[0] = 1900
        for limits in ({"maxRatingDifference": 100}, {"maxMatchProbability": .55}):
            context = load_context(reader.preview(**limits), "token", reader)
            self.assertEqual(generate(context, time.perf_counter() + 1)["status"], "INFEASIBLE")
