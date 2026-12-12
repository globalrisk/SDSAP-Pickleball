"""Measure the application search across squad splits with fixed rating inputs."""
import argparse
import sys
import threading
import time
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))

from server.duel_service import find_balance_limit, generate, load_context
from server.duel_telemetry import SearchTelemetry
from server.test_duel_quality import assert_schedule, spread_roster
from server.test_duel_service import Reader


def run(player_count, cap, seconds, mode):
    reader = spread_roster() if player_count == 10 else Reader(player_count // 2)
    if player_count != 10:
        reader.ratings = [1750 - i * 500 / (player_count - 1) for i in range(player_count)]
        reader.deviations = [100] * player_count
    settings = {**reader.body()["settings"], "maxMatchProbability": cap}
    context = load_context(reader.body(settings=settings, searchMode=mode), "token", reader)
    context["seed"] = 0
    telemetry = SearchTelemetry()
    telemetry.start_search(context)
    deadline = time.perf_counter() + seconds
    cancelled = threading.Event()
    if mode == "balance":
        result = find_balance_limit(context, cancelled, lambda _: None, deadline=deadline)
        witness = result["witness"]
        if witness:
            validation = {**context, "settings": {**settings, "maxMatchProbability": result["cap"]}}
            assert_schedule(unittest.TestCase(), validation, witness["squads"], witness["option"]["games"])
    else:
        result = generate(context, cancelled, lambda _: None, deadline=deadline,
                          on_preview=lambda preview: telemetry.preview_sent(preview["options"][0]))
        if result["options"]:
            assert_schedule(unittest.TestCase(), context, result["squads"], result["options"][0]["games"])
    telemetry.record(result["status"].lower(), result=result)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seconds", type=float, default=30, help="time budget per case")
    parser.add_argument("--players", type=int, choices=(8, 10, 12, 14, 16), nargs="+", default=[8, 10, 12, 14, 16])
    args = parser.parse_args()
    if args.seconds <= 0:
        parser.error("--seconds must be positive")
    for count in args.players:
        cases = ((.60, "generate"), (.67, "generate"), (.60, "balance")) if count == 10 else ((.65, "generate"),)
        for cap, mode in cases:
            run(count, cap, args.seconds, mode)
