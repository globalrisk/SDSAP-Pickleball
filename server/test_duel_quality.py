"""Validate scheduler output independently of the solver model."""
import math
import threading
import time
import unittest
from collections import Counter, defaultdict

from server.duel_service import find_balance_limit, generate, load_context
from server.test_duel_service import Reader


def assert_schedule(test, context, squads, games):
    settings = context["settings"]
    size = len(context["roster"]) // 2
    test.assertEqual(list(map(len, squads)), [size, size])
    test.assertCountEqual(squads[0] + squads[1], context["roster"])
    test.assertEqual(len(games), size * (size - 1) // 2)
    test.assertEqual([g["sequenceNumber"] for g in games], list(range(1, len(games) + 1)))
    rounds = defaultdict(list)
    matchups = set()
    appearances, partners, opponents = Counter(), Counter(), Counter()
    chances = []
    for game in games:
        home, away = game["homePoolPlayerIds"], game["awayPoolPlayerIds"]
        test.assertEqual(len(home), len(set(home)))
        test.assertEqual(len(away), len(set(away)))
        test.assertEqual((len(home), len(away)), (2, 2))
        test.assertTrue(set(home) <= set(squads[0]) and set(away) <= set(squads[1]))
        lineup = tuple(sorted(home + away))
        test.assertNotIn(lineup, matchups)
        matchups.add(lineup)
        appearances.update(lineup)
        rounds[game["roundNumber"]].extend(lineup)
        partners.update(map(lambda ids: tuple(sorted(ids)), (home, away)))
        opponents.update((a, b) for a in home for b in away)
        rating = [context["pool"][p]["rating"] for p in home + away]
        if settings.get("maxRatingDifference") is not None:
            test.assertLessEqual(max(rating) - min(rating), settings["maxRatingDifference"])
        variance = 250_000 + sum(context["pool"][p]["rating_deviation"] ** 2 for p in lineup)
        p = (1 + math.erf((sum(rating[:2]) - sum(rating[2:])) / math.sqrt(2 * variance))) / 2
        test.assertLessEqual(max(p, 1 - p), settings.get("maxMatchProbability", .65) + 1e-7)
        chances.extend([p] * settings.get("gamesPerFixture", 1))

    test.assertEqual(sorted(rounds), list(range(1, size + size % 2)))
    for lineup in rounds.values():
        test.assertEqual(len(lineup), 4 * (size // 2))
        test.assertEqual(len(set(lineup)), len(lineup))
    test.assertEqual(appearances, dict.fromkeys(context["roster"], size - 1))
    test.assertLessEqual(max(partners.values()), settings["maxPartnerMeetings"] or size - 1)
    test.assertLessEqual(max(opponents.values()), settings["maxOpponentMeetings"] or size - 1)

    # Multiply the win/loss polynomials without relying on the solver's forecast.
    distribution = [1]
    for p in chances:
        distribution = [a * (1 - p) + b * p for a, b in zip(distribution + [0], [0] + distribution)]
    middle = len(chances) // 2
    wins = sum(distribution[middle + 1:])
    losses = sum(distribution[:middle + len(chances) % 2])
    test.assertLessEqual(abs(wins / (wins + losses) - .5), .050001)


def spread_roster():
    reader = Reader(5)
    reader.ratings = [1945, 1830, 1620, 1593, 1579, 1574, 1543, 1236, 1155, 880]
    reader.deviations = [100] * 9 + [129]
    return reader


class ScheduleQualityTests(unittest.TestCase):
    def test_wide_rating_spread_rejects_strict_cap_and_returns_a_quality_schedule_at_67(self):
        reader = spread_roster()
        settings = {**reader.body()["settings"], "maxMatchProbability": .60}
        context = load_context(reader.body(settings=settings), "token", reader)
        result = generate(context, threading.Event(), lambda _: None, deadline=time.perf_counter() + 5)
        self.assertEqual(result["status"], "INFEASIBLE")
        self.assertEqual(len(result["provenInfeasibleSplitIds"]), 126)
        context["settings"]["maxMatchProbability"] = .67
        previews = []
        result = generate(context, threading.Event(), lambda _: None, deadline=time.perf_counter() + 5,
                          on_preview=previews.append)
        self.assertEqual(result["status"], "FEASIBLE")
        for preview in [*previews, result]:
            assert_schedule(self, context, preview["squads"], preview["options"][0]["games"])
        games = result["options"][0]["games"]
        partners = {tuple(sorted(ids)) for game in games for ids in (game["homePoolPlayerIds"], game["awayPoolPlayerIds"])}
        opponents = {(a, b) for game in games for a in game["homePoolPlayerIds"] for b in game["awayPoolPlayerIds"]}
        self.assertGreaterEqual(len(partners) + len(opponents), 41)

    def test_balance_recommendation_carries_a_valid_witness_at_the_proved_cap(self):
        reader = spread_roster()
        settings = {**reader.body()["settings"], "maxMatchProbability": .60}
        context = load_context(reader.body(settings=settings), "token", reader)
        result = find_balance_limit(context, threading.Event(), lambda _: None, deadline=time.perf_counter() + 5)
        self.assertEqual(result["status"], "proved")
        self.assertEqual(round((result["cap"] - result["ruledOutThrough"]) * 10_000), 1)
        self.assertGreater(result["cap"], .60)
        self.assertLessEqual(result["cap"], .67)
        self.assertEqual(settings["maxMatchProbability"], .60)
        context["settings"] = {**settings, "maxMatchProbability": result["cap"]}
        assert_schedule(self, context, result["witness"]["squads"], result["witness"]["option"]["games"])
