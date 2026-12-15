"""Read a league-scoped Free Style preview request and check for concurrent edits."""
import math
import secrets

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
        result = {"status": "INFEASIBLE", "games": [], "suggestions": necessary}
    else:
        result = solve(context["roster"], context["pool"], settings, context["partnerships"],
                       seed=secrets.randbits(30), deadline=deadline)
        if result["status"] == "INFEASIBLE":
            # Propose a change without silently relaxing any constraint.
            result["suggestions"] = {key: None for key in LIMITS if settings.get(key) is not None}
    verify_snapshot(context)
    return result
