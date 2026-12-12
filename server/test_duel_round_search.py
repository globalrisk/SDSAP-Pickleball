import json
import threading
import time
import unittest
from itertools import combinations
from pathlib import Path

from server.duel_round_search import complete_rounds, rounds_can_cover_season, search_rounds
from server.duel_solver import solve
from server.duel_service import generate, load_context
from server.test_duel_service import Reader
from unittest.mock import patch


SETTINGS = {"maxPartnerMeetings": 2, "maxOpponentMeetings": 3, "maxMatchProbability": .65}


class RoundSearchTests(unittest.TestCase):
    def test_exact_quality_matches_cp_sat_with_history_and_two_game_fixtures(self):
        recipes = json.loads(Path("server/duel_skeletons.json").read_text())
        for size in (4, 5, 6):
            with self.subTest(size=size):
                settings = {**SETTINGS, "gamesPerFixture": 2}
                edges = list(combinations(range(size), 2))
                width = len(edges)
                probabilities = [.95] * (width ** 2)
                for game in recipes[str(size)]:
                    h = edges.index(tuple(game["home"]))
                    a = edges.index(tuple(game["away"]))
                    probabilities[h * width + a] = .50 + ((h + a) % 3 - 1) / 100
                    probabilities[h * width + (a + 1) % width] = .5
                history = [[index % 4 for index in range(width)], list(reversed(range(width)))]
                rounds = complete_rounds(size, settings, probabilities, None)
                self.assertTrue(rounds_can_cover_season(size, rounds))
                solution, rank, complete = search_rounds(
                    size, settings, probabilities, rounds, history, time.perf_counter() + 2, threading.Event()
                )
                reference = solve({
                    "size": size, "settings": settings, "probabilities": probabilities,
                    "maxWorst": .65, "seconds": 3, "profile": "variety", "partnerHistory": history,
                })
                self.assertTrue(complete)
                self.assertEqual(reference["status"], "OPTIMAL")
                self.assertEqual(rank, reference["rank"])
                self.assertEqual(len(solution["games"]), size * (size - 1) // 2)

    def test_odd_squads_cannot_share_an_away_bye_across_rounds(self):
        self.assertFalse(rounds_can_cover_season(5, [[(1, (0, 1))]] * 5))

    def test_time_limited_search_cannot_prove_infeasibility(self):
        probabilities = [.5] * 100
        rounds = complete_rounds(5, SETTINGS, probabilities, None)
        history = [[0] * 10] * 2
        self.assertEqual(
            search_rounds(5, SETTINGS, probabilities, rounds, history, time.perf_counter(), threading.Event()),
            (None, None, False),
        )

    def test_eight_player_roster_finishes_without_cp_sat(self):
        reader = Reader()
        context = load_context(reader.body(), "token", reader)
        with patch("server.duel_solver.solve") as fallback:
            result = generate(context, threading.Event(), lambda _: None)
        fallback.assert_not_called()
        self.assertEqual(result["status"], "FEASIBLE")
        self.assertEqual(result["options"][0]["solver"]["coverageProof"], "roster")
