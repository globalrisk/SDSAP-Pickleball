"""Read a league-scoped Free Style preview request and check for concurrent edits."""
from collections import Counter
from itertools import product
import math
import secrets
import time

from server.solver_common import ApiError, load_season, verify_snapshot

LIMITS = ("maxPartnerMeetings", "maxOpponentMeetings", "maxMatchProbability", "maxRatingDifference")


def load_context(body, token, reader=None):
    context = load_season(body, token, reader, season_format="mixer", roster_sizes=range(5, 17),
                          stale_code="MIXER_STALE_DRAFT")
    roster = body.get("rosterIds")
    if not isinstance(roster, list) or not all(isinstance(p, str) for p in roster):
        raise ApiError("SOLVER_INVALID_REQUEST")
    if sorted(roster) != sorted(context["roster"]):
        raise ApiError("MIXER_STALE_DRAFT", 409)

    settings = body.get("settings")
    if not isinstance(settings, dict) or set(settings) - {"courtCount", "matchCount", *LIMITS}:
        raise ApiError("SOLVER_INVALID_LIMITS")
    size = len(roster)
    for key, minimum, maximum in (("courtCount", 1, size // 4), ("matchCount", math.ceil(size / 4), 3 * size)):
        if type(settings.get(key)) is not int or not minimum <= settings[key] <= maximum:
            raise ApiError("SOLVER_INVALID_LIMITS")
    for key in LIMITS[:2]:
        value = settings.get(key)
        if value is not None and (type(value) is not int or not 1 <= value <= 12):
            raise ApiError("SOLVER_INVALID_LIMITS")
    for key in LIMITS[2:]:
        value = settings.get(key)
        if value is None:
            continue
        if type(value) not in (float, int) or not math.isfinite(value) or value < 0:
            raise ApiError("SOLVER_INVALID_LIMITS")
        if key == "maxMatchProbability" and not .5 <= value <= 1:
            raise ApiError("SOLVER_INVALID_LIMITS")

    history = {frozenset(pair["poolPlayerIds"]): len(pair["seasonIds"])
               for pair in context["history"]["partnerships"]}
    return {**context, "settings": settings, "partnerships": history}


def suggest_limits(context, necessary, deadline):
    """Find a witnessed relaxation. Any selection can use one game per round."""
    from ortools.sat.python import cp_model
    from server.mixer_solver import add_counts, candidates, run

    settings = context["settings"]
    roster = sorted(context["roster"])
    pool = context["pool"]
    active = [key for key in LIMITS if settings.get(key) is not None]
    if not active or time.perf_counter() >= deadline:
        return {}
    # Keep the original request untouched. Model all relaxations together so a
    # suggested bundle is feasible even when several limits conflict.
    model = cp_model.CpModel()
    counts = {}
    relaxed = {**settings, **dict.fromkeys(LIMITS)}
    peaks = {}
    changes = {}
    for key in active:
        changes[key] = model.new_bool_var("")
        if key in LIMITS[:2]:
            peaks[key] = model.new_int_var(necessary.get(key, settings[key]), 12, "")
            model.add(peaks[key] <= settings[key]).only_enforce_if(~changes[key])
    probability = model.new_int_var(0, 100, "")
    for game in candidates(roster, pool, relaxed, {}):
        if time.perf_counter() >= deadline:
            return {}
        selected = model.new_bool_var("")
        counts[game] = selected
        if "maxMatchProbability" in changes:
            favorite = .5 + game.imbalance
            if favorite > settings["maxMatchProbability"] + 2e-8:
                model.add_implication(selected, changes["maxMatchProbability"])
                model.add(probability >= math.ceil((favorite - 2e-8) * 100)).only_enforce_if(selected)
        if "maxRatingDifference" in changes:
            ratings = [pool[p]["rating"] for p in game.players]
            if max(ratings) - min(ratings) > settings["maxRatingDifference"]:
                model.add_implication(selected, changes["maxRatingDifference"])
    add_counts(model, roster, relaxed, counts, peaks=peaks)
    # Fewest changed limits, then prefer adjusting probability alone, then
    # smallest meeting ceilings and lowest whole-percent probability.
    others = sum(flag for key, flag in changes.items() if key != "maxMatchProbability")
    model.minimize(((sum(changes.values()) * 4 + others) * 25 + sum(peaks.values())) * 101 + probability)
    status, solver = run(model, deadline, 1)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return {}
    partners, opponents = Counter(), Counter()
    cap = spread = 0
    for game, selected in counts.items():
        if solver.value(selected):
            partners.update([game.home, game.away])
            opponents.update(frozenset(pair) for pair in product(game.home, game.away))
            cap = max(cap, .5 + game.imbalance)
            ratings = [pool[p]["rating"] for p in game.players]
            spread = max(spread, max(ratings) - min(ratings))
    values = dict(maxPartnerMeetings=max(partners.values()), maxOpponentMeetings=max(opponents.values()),
                  maxMatchProbability=math.ceil((cap - 2e-8) * 100) / 100,
                  maxRatingDifference=math.ceil(spread))
    return {key: values[key] for key in active
            if values[key] > settings[key] and
            (key != "maxMatchProbability" or cap > settings[key] + 2e-8) and
            (key != "maxRatingDifference" or spread > settings[key])}


def generate(context, deadline):
    from server.mixer_solver import solve
    settings = context["settings"]
    size = len(context["roster"])
    max_games = math.ceil(4 * settings["matchCount"] / size)
    necessary = {}
    for key, encounters in (("maxPartnerMeetings", max_games), ("maxOpponentMeetings", 2 * max_games)):
        lower = math.ceil(encounters / (size - 1))
        if settings.get(key) is not None and settings[key] < lower:
            necessary[key] = lower
    if necessary:
        result = {"status": "INFEASIBLE", "games": []}
    else:
        result = solve(context["roster"], context["pool"], settings, context["partnerships"],
                       seed=secrets.randbits(30), deadline=deadline)
    if result["status"] == "INFEASIBLE":
        suggestions = suggest_limits(context, necessary, deadline)
        if suggestions:
            result["suggestions"] = suggestions
    verify_snapshot(context)
    return result
