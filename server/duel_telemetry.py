"""Aggregate timing and schedule quality for the Team Duel solver endpoint."""
import json
import time
from collections import Counter

from server.duel_service import lineup_probability


def schedule_quality(context, option):
    from server.duel_solver import EPS, forecast

    games = option["games"]
    probabilities = []
    partners = Counter()
    opponents = Counter()
    for game in games:
        home, away = game["homePoolPlayerIds"], game["awayPoolPlayerIds"]
        probabilities.append(lineup_probability(context["pool"], home, away))
        partners.update([tuple(sorted(home)), tuple(sorted(away))])
        opponents.update((a, b) for a in home for b in away)
    favorites = [max(chance, 1 - chance) for chance in probabilities]
    season = forecast(probabilities, context["settings"].get("gamesPerFixture", 1))
    decisive = season["decisiveHome"]
    return {
        "fixtures": len(games),
        "worstFavoritePct": percent(max(favorites)),
        "averageFavoritePct": percent(sum(favorites) / len(games)),
        "fixturesWithin60": sum(value <= .60 + EPS for value in favorites),
        "decisiveSeasonFavoritePct": percent(max(decisive, 1 - decisive)) if decisive is not None else None,
        "distinctPartners": len(partners),
        "distinctOpponents": len(opponents),
        "maxPartnerMeetings": max(partners.values()),
        "maxOpponentMeetings": max(opponents.values()),
        "solverStatus": option["solver"]["status"],
        "coverageProof": option["solver"].get("coverageProof"),
    }


def percent(value):
    return round(value * 100, 4)


class SearchTelemetry:
    def __init__(self):
        self.started_at = time.monotonic()
        self.context = None
        self.search_started_at = None
        self.preview_at = None
        self.last_preview = None

    def start_search(self, context):
        self.context = context
        self.search_started_at = time.monotonic()

    def preview_sent(self, option):
        if self.preview_at is None:
            self.preview_at = time.monotonic()
        self.last_preview = option

    def record(self, outcome, *, result=None, error_code=None):
        ended_at = time.monotonic()
        context = self.context
        event = {
            "event": "duel_search",
            "version": 1,
            "outcome": outcome,
            "requestMs": round((ended_at - self.started_at) * 1000),
        }
        if error_code:
            event["errorCode"] = error_code
        if context is not None:
            settings = context["settings"]
            event.update({
                "mode": context["searchMode"],
                "rosterSize": len(context["roster"]),
                "capPct": percent(settings.get("maxMatchProbability", .65)),
                "gamesPerFixture": settings.get("gamesPerFixture", 1),
                "partnerLimit": settings["maxPartnerMeetings"],
                "opponentLimit": settings["maxOpponentMeetings"],
                "ratingDifferenceLimit": settings.get("maxRatingDifference"),
                "contextMs": round((self.search_started_at - self.started_at) * 1000),
                "searchMs": round((ended_at - self.search_started_at) * 1000),
                "firstPreviewMs": None if self.preview_at is None else round((self.preview_at - self.started_at) * 1000),
            })
            if result and "totalSplits" in result:
                event["totalSplits"] = result["totalSplits"]
                event["provedSplits"] = len(result["provenInfeasibleSplitIds"])
                event["previouslyProvedSplits"] = len(set(context["skipSplitIds"]))
            balance = result if context["searchMode"] == "balance" else (result or {}).get("balance")
            if balance:
                event["balanceStatus"] = balance["status"]
                event["recommendedCapPct"] = None if balance["cap"] is None else percent(balance["cap"])
            options = (result or {}).get("options", [])
            witness = (balance or {}).get("witness")
            if options:
                event["qualitySource"] = "result"
                event["quality"] = schedule_quality(context, options[0])
            elif witness:
                event["qualitySource"] = "recommendation"
                event["quality"] = schedule_quality(context, witness["option"])
            elif self.last_preview is not None:
                event["qualitySource"] = "preview"
                event["quality"] = schedule_quality(context, self.last_preview)
        print(json.dumps(event, separators=(",", ":"), allow_nan=False), flush=True)
