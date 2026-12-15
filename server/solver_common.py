"""Shared read-only Supabase context and TrueSkill calculations for scheduling."""
import json
import math
import os
import uuid
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

SEARCH_SECONDS = 240
FINAL_CHECK_SECONDS = 20
STREAM_TIMEOUT_SECONDS = 280


class SolverHandler(BaseHTTPRequestHandler):
    def send_json(self, status, data):
        payload = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        try:
            import ortools
            from ortools.sat.python import cp_model
            cp_model.CpModel()
            self.send_json(200, {"engine": "cp-sat", "version": 1, "ortools": ortools.__version__})
        except ImportError:
            self.send_json(503, {"error": "SOLVER_NOT_CONFIGURED"})


class ApiError(Exception):
    def __init__(self, code, status=400):
        super().__init__(code)
        self.code, self.status = code, status


class SupabaseReader:
    def __init__(self, token):
        self.url = (os.environ.get("SUPABASE_URL") or os.environ.get("VITE_SUPABASE_URL") or "").rstrip("/")
        self.key = os.environ.get("SUPABASE_ANON_KEY") or os.environ.get("VITE_SUPABASE_ANON_KEY")
        if not self.url or not self.key:
            raise ApiError("SOLVER_NOT_CONFIGURED", 503)
        self.token = token

    def request(self, path, query=None, body=None):
        url = self.url + path + ("?" + urlencode(query) if query else "")
        data = json.dumps(body).encode() if body is not None else None
        request = Request(url, data=data, headers={"apikey": self.key, "Authorization": "Bearer " + self.token, "Content-Type": "application/json"})
        try:
            with urlopen(request, timeout=8) as response:
                return json.load(response)
        except HTTPError as error:
            raise ApiError("SOLVER_UNAUTHORIZED" if error.code in (401, 403) else "SOLVER_DATA_UNAVAILABLE", 401 if error.code in (401, 403) else 502) from None
        except (URLError, TimeoutError, ValueError):
            raise ApiError("SOLVER_DATA_UNAVAILABLE", 502) from None

    def rpc(self, name, body):
        return self.request("/rest/v1/rpc/" + name, body=body)


def identifier(value):
    try:
        return str(uuid.UUID(value))
    except (ValueError, TypeError, AttributeError):
        raise ApiError("SOLVER_INVALID_REQUEST") from None


def load_season(body, token, reader, *, season_format, roster_sizes, stale_code):
    if not isinstance(body, dict) or not isinstance(token, str) or not token:
        raise ApiError("SOLVER_UNAUTHORIZED", 401)
    reader = reader or SupabaseReader(token)
    user = reader.request("/auth/v1/user")
    if user.get("app_metadata", {}).get("role") != "admin":
        raise ApiError("SOLVER_FORBIDDEN", 403)
    season_id = identifier(body.get("seasonId"))
    seasons = reader.request("/rest/v1/seasons", {"id": "eq." + season_id, "select": "id,league_id,status,format"})
    if len(seasons) != 1:
        raise ApiError("SOLVER_SEASON_UNAVAILABLE", 404)
    season = seasons[0]
    if season["status"] != "active" or season["format"] != season_format:
        raise ApiError("SOLVER_SEASON_UNAVAILABLE", 409)
    league_id = season["league_id"]
    if identifier(body.get("leagueId")) != league_id:
        raise ApiError("SOLVER_INVALID_REQUEST")
    snapshot = reader.rpc("league_duel_rating_snapshot", {"p_league_id": league_id})
    if snapshot != {"revision": body.get("revision"), "fingerprint": body.get("fingerprint")}:
        raise ApiError(stale_code, 409)
    with ThreadPoolExecutor(max_workers=4) as executor:
        roster_future = executor.submit(reader.request, "/rest/v1/season_roster", {"season_id": "eq." + season_id, "select": "pool_player_id"})
        pool_future = executor.submit(reader.request, "/rest/v1/league_players", {"league_id": "eq." + league_id, "select": "pool_player_id,rating,rating_deviation,status"})
        fixtures_future = executor.submit(reader.request, "/rest/v1/matches", {"season_id": "eq." + season_id, "select": "id", "limit": "1"})
        history_future = executor.submit(reader.rpc, "league_duel_partner_history", {"p_season_id": season_id})
        roster, pool, fixtures, history = roster_future.result(), pool_future.result(), fixtures_future.result(), history_future.result()
    if fixtures:
        raise ApiError("SOLVER_SEASON_HAS_MATCHES", 409)
    ids = [row["pool_player_id"] for row in roster]
    if len(ids) not in roster_sizes:
        raise ApiError("SOLVER_INVALID_ROSTER")
    by_id = {row["pool_player_id"]: row for row in pool}
    for player in ids:
        row = by_id.get(player)
        if not row or row["status"] != "active" or any(type(row.get(key)) not in (float, int) or not math.isfinite(row[key]) for key in ("rating", "rating_deviation")) or row["rating_deviation"] < 0:
            raise ApiError("SOLVER_INVALID_ROSTER")
    return {"reader": reader, "seasonId": season_id, "leagueId": league_id, "snapshot": snapshot,
            "roster": ids, "pool": by_id, "history": history, "staleCode": stale_code}


def verify_snapshot(context):
    reader = context["reader"]
    roster = reader.request("/rest/v1/season_roster", {"season_id": "eq." + context["seasonId"], "select": "pool_player_id"})
    if {row["pool_player_id"] for row in roster} != set(context["roster"]) or reader.rpc(
        "league_duel_rating_snapshot", {"p_league_id": context["leagueId"]}
    ) != context["snapshot"]:
        raise ApiError(context["staleCode"], 409)


def normal_cdf(z):
    # Same complementary-error approximation used by ts-gaussian and SQL.
    x = -z / math.sqrt(2)
    a = abs(x)
    t = 1 / (1 + a / 2)
    r = t * math.exp(-a*a - 1.26551223 + t*(1.00002368 + t*(.37409196 + t*(.09678418 + t*(-.18628806 + t*(.27886807 + t*(-1.13520398 + t*(1.48851587 + t*(-.82215223 + t*.17087277)))))))))
    return .5 * (r if x >= 0 else 2-r)


def lineup_probability(pool, home, away):
    hp, ap = [pool[p] for p in home], [pool[p] for p in away]
    delta = sum(p["rating"] for p in hp) - sum(p["rating"] for p in ap)
    variance = 250000 + sum(p["rating_deviation"] ** 2 for p in hp + ap)
    return normal_cdf(delta / math.sqrt(variance))
