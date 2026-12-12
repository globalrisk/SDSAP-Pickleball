"""Fixed-squad CP-SAT scheduling. No database access or fixture writes."""
import itertools
import json
import math
import sys
import time
import threading
import random
from pathlib import Path

import ortools
from ortools.sat.python import cp_model

EPS = 1e-12


def forecast(probabilities, games_per_fixture=1):
    """Same independent-game distribution as src/lib/seasonForecast.ts."""
    if games_per_fixture == 2:
        probabilities = [chance for chance in probabilities for _ in range(2)]
    distribution = [1.0] + [0.0] * len(probabilities)
    for i, probability in enumerate(probabilities):
        for wins in range(i + 1, -1, -1):
            distribution[wins] = distribution[wins] * (1 - probability) + (
                distribution[wins - 1] * probability if wins else 0
            )
    home = sum(p for wins, p in enumerate(distribution) if 2 * wins > len(probabilities))
    away = sum(p for wins, p in enumerate(distribution) if 2 * wins < len(probabilities))
    tie = distribution[len(probabilities) // 2] if len(probabilities) % 2 == 0 else 0
    return {"home": home, "away": away, "tie": tie,
            "decisiveHome": home / (home + away) if home + away > 0 else None}


def balanced(result):
    return result["decisiveHome"] is not None and .45 - EPS <= result["decisiveHome"] <= .55 + EPS


def rating_difference_mask(size, settings, ratings=None):
    """Allowed doubles matchups, in the same edge order as probabilities."""
    maximum = settings.get("maxRatingDifference")
    if maximum is not None and (type(maximum) not in (int, float) or not math.isfinite(maximum) or maximum < 0 or maximum != math.floor(maximum)):
        raise ValueError("Invalid ranking-point limit")
    edges = list(itertools.combinations(range(size), 2))
    if maximum is None:
        return [True] * len(edges) ** 2
    if not isinstance(ratings, list) or len(ratings) != 2 or any(not isinstance(side, list) or len(side) != size for side in ratings):
        raise ValueError("Authoritative ratings required for ranking-point limit")
    if any(type(r) not in (float, int) or not math.isfinite(r) for side in ratings for r in side):
        raise ValueError("Invalid authoritative rating")
    return [max(values) - min(values) <= maximum
            for h in edges for a in edges
            for values in [[ratings[0][i] for i in h] + [ratings[1][i] for i in a]]]


COST_SCALE = 1_000_000


def matchup_contacts(size, edges):
    """IDs for the two partnerships and four opponent pairings of each game."""
    width = len(edges)
    return [(h, width + a, *(2 * width + p * size + q for p in home for q in away))
            for h, home in enumerate(edges) for a, away in enumerate(edges)]


def variety_rank(size, edges, meetings, costs, history_weights):
    """The same lexicographic quality order for both search methods."""
    width = len(edges)
    endpoints = (edges + [(i + size, j + size) for i, j in edges]
                 + [(i, j + size) for i in range(size) for j in range(size)])
    distinct = [0] * (2 * size)
    pairs = repeats = history = 0
    for contact, count in enumerate(meetings):
        if count:
            left, right = endpoints[contact]
            distinct[left] += 1
            distinct[right] += 1
            pairs += 1
            repeats += count * (count - 1) // 2
            if contact < 2 * width:
                history += history_weights[contact // width][contact % width]
    return (-pairs, -min(distinct), repeats, max(costs),
            sum(round(cost * COST_SCALE) for cost in costs), history)


def schedule_solution(edges, selected, probabilities, games_per_fixture):
    chances = [probabilities[game] for _, game in selected]
    return {
        "games": [{"round": round_index + 1, "home": list(edges[game // len(edges)]),
                   "away": list(edges[game % len(edges)])} for round_index, game in selected],
        "forecast": forecast(chances, games_per_fixture),
        "worstFavorite": max(max(p, 1 - p) for p in chances),
    }


def solve(request, cancelled=None, *, initial=None):
    """Solve one split, optionally seeded with a verified result for the same inputs."""
    cancelled = cancelled or threading.Event()
    started = time.perf_counter()
    size = request["size"]
    if size not in (4, 5, 6, 7, 8):
        raise ValueError("Squad size must be 4..8")
    settings = request["settings"]
    games_per_fixture = settings.get("gamesPerFixture", 1)
    partner_cap = settings["maxPartnerMeetings"]
    opponent_cap = settings["maxOpponentMeetings"]
    for cap in (partner_cap, opponent_cap):
        if cap is not None and (type(cap) is not int or not 1 <= cap < size):
            raise ValueError("Invalid meeting cap")
    partner_cap = partner_cap if partner_cap is not None else size - 1
    opponent_cap = opponent_cap if opponent_cap is not None else size - 1
    probabilities = request["probabilities"]
    edges = list(itertools.combinations(range(size), 2))
    game_count = len(edges) ** 2
    if len(probabilities) != game_count or any(not math.isfinite(p) or not 0 <= p <= 1 for p in probabilities):
        raise ValueError("Expected one authoritative probability per pair of doubles lineups")
    allowed = rating_difference_mask(size, settings, request.get("ratings"))
    round_eligible = request.get("roundEligible")
    if round_eligible is not None:
        allowed = [value and game in round_eligible for game, value in enumerate(allowed)]
    costs = [max(p, 1 - p) for p in probabilities]
    levels = sorted(set(costs))
    ranks = {cost: i for i, cost in enumerate(levels)}
    rounds = size - 1 + size % 2
    total_games = size * (size - 1) // 2
    limit = request.get("seconds", 15)
    if not math.isfinite(limit) or limit <= 0:
        raise ValueError("Positive finite benchmark time budget required")
    deadline = started + limit
    profile = request.get("profile", "primary")
    if profile not in ("primary", "variety"):
        raise ValueError("Unknown solver profile")
    model = cp_model.CpModel()
    variables = {}
    by_round = [[] for _ in range(rounds)]
    by_game = [[] for _ in range(game_count)]
    appearances = [[[] for _ in range(2 * size)] for _ in range(rounds)]
    partners = [[[] for _ in edges] for _ in range(2)]
    opponents = [[[] for _ in range(size)] for _ in range(size)]
    upper = request.get("maxWorst", 1)
    worst = model.new_int_var(0, len(levels) - 1, "worst_rank")
    for r in range(rounds):
        for h, home in enumerate(edges):
            # Any odd-squad schedule can label its rounds by the home bye.
            # This removes round permutations without restricting matchups.
            if size % 2 and r in home:
                continue
            for a, away in enumerate(edges):
                g = h * len(edges) + a
                if not allowed[g] or costs[g] > upper + EPS:
                    continue
                x = model.new_bool_var(f"r{r}_g{g}")
                variables[r, g] = x
                by_round[r].append(x)
                by_game[g].append(x)
                partners[0][h].append(x)
                partners[1][a].append(x)
                for p in home:
                    appearances[r][p].append(x)
                for p in away:
                    appearances[r][size + p].append(x)
                for p in home:
                    for q in away:
                        opponents[p][q].append(x)
                model.add(worst >= ranks[costs[g]]).only_enforce_if(x)
        model.add(sum(by_round[r]) == size // 2)
        for player in range(2 * size):
            model.add(sum(appearances[r][player]) <= 1)
    for player in range(2 * size):
        model.add(sum(x for r in range(rounds) for x in appearances[r][player]) == size - 1)
    partner_used = [[], []]
    for side, pairs in enumerate(partners):
        for pair_index, pair in enumerate(pairs):
            used = model.new_bool_var(f"partner_used_{side}_{pair_index}")
            model.add(sum(pair) <= partner_cap * used)
            model.add(sum(pair) >= used)
            partner_used[side].append(used)
    opponent_used = [[None for _ in range(size)] for _ in range(size)]
    opponent_counts = []
    for p, row in enumerate(opponents):
        for q, pair in enumerate(row):
            used = model.new_bool_var(f"opponent_used_{p}_{q}")
            model.add(sum(pair) <= opponent_cap * used)
            model.add(sum(pair) >= used)
            opponent_used[p][q] = used
            count = model.new_int_var(0, opponent_cap, f"opponent_count_{p}_{q}")
            model.add(count == sum(pair))
            opponent_counts.append(count)
    # These are consequences of participation and the caps, not new coverage
    # rules. Explicit cardinality constraints give SAT propagation more help.
    player_edges = [[e for e, pair in enumerate(edges) if p in pair] for p in range(size)]
    player_partner_counts = [sum(side[e] for e in indices) for side in partner_used for indices in player_edges]
    min_partners = math.ceil((size - 1) / partner_cap)
    for count in player_partner_counts:
        model.add(count >= min_partners)
    player_opponent_counts = [sum(row) for row in opponent_used] + [
        sum(row[p] for row in opponent_used) for p in range(size)
    ]
    for count in player_opponent_counts:
        model.add(count >= math.ceil(2 * (size - 1) / opponent_cap))
    counts = []
    for g, xs in enumerate(by_game):
        count = model.new_int_var(0, 1, f"count_{g}")
        model.add(count == sum(xs))
        counts.append(count)
    if not size % 2:
        first_games = []
        for r in range(rounds):
            first = model.new_int_var(0, game_count, f"first_{r}")
            model.add_min_equality(first, [g + (game_count - g) * (1 - x)
                                         for (round_index, g), x in variables.items() if round_index == r])
            first_games.append(first)
        for r in range(rounds - 1):
            model.add(first_games[r] <= first_games[r + 1])
    history_weights = request.get("partnerHistory", [[0] * len(edges), [0] * len(edges)])
    if profile == "primary":
        # Retain the single-objective model for the offline benchmark.
        objectives = [worst]
    else:
        mean_cost = sum(round(costs[g] * COST_SCALE) * x for (_, g), x in variables.items())
        history = sum(history_weights[side][e] * used for side in range(2) for e, used in enumerate(partner_used[side]))
        covered = sum(used for row in opponent_used for used in row)
        used_partners = sum(used for side in partner_used for used in side)
        contact_floor = model.new_int_var(0, 2 * size - 1, "fewest_distinct_people")
        model.add_min_equality(contact_floor, [
            p + o for p, o in zip(player_partner_counts, player_opponent_counts)
        ])
        # One extra pair outweighs any change in the per-player minimum.
        coverage_score = (covered + used_partners) * (2 * size) + contact_floor
        partner_meeting_counts = []
        for side, pairs in enumerate(partners):
            for edge, games in enumerate(pairs):
                count = model.new_int_var(0, partner_cap, f"partner_count_{side}_{edge}")
                model.add(count == sum(games))
                partner_meeting_counts.append(count)
        repeats = []
        for counts_by_role, cap in ((partner_meeting_counts, partner_cap), (opponent_counts, opponent_cap)):
            penalties = [n * (n - 1) // 2 for n in range(cap + 1)]
            for count in counts_by_role:
                repeat = model.new_int_var(0, penalties[-1], f"repeats_{len(repeats)}")
                model.add_element(count, penalties, repeat)
                repeats.append(repeat)
        objectives = [-coverage_score, sum(repeats), worst, mean_cost, history]
    model.minimize(objectives[0])
    build_ms = (time.perf_counter() - started) * 1000
    first_balanced_ms = None
    rejected = 0
    attempts = 0
    branches = 0
    conflicts = 0
    proved = 0
    pair_upper_bound = None
    edge_indices = {edge: i for i, edge in enumerate(edges)}

    def game_index(game):
        return edge_indices[tuple(game["home"])] * len(edges) + edge_indices[tuple(game["away"])]

    def candidate(value):
        selected = [(r, g) for (r, g), variable in variables.items() if value(variable)]
        assert len(selected) == total_games
        return schedule_solution(edges, selected, probabilities, games_per_fixture)

    contacts = matchup_contacts(size, edges) if profile == "variety" else None

    def rank(result):
        if profile == "primary":
            return (result["worstFavorite"],)
        indices = [game_index(g) for g in result["games"]]
        meetings = [0] * (2 * len(edges) + size * size)
        for game in indices:
            for contact in contacts[game]:
                meetings[contact] += 1
        return variety_rank(size, edges, meetings, [costs[g] for g in indices], history_weights)

    best = initial
    best_rank = rank(best) if best else None
    if best:
        first_balanced_ms = 0

    on_incumbent = request.get("onIncumbent")
    first_only = request.get("firstOnly", False)

    def keep(result):
        nonlocal best, best_rank, first_balanced_ms
        score = rank(result)
        if best_rank is None or score < best_rank:
            best, best_rank = result, score
            if first_balanced_ms is None:
                first_balanced_ms = (time.perf_counter() - started) * 1000
            if on_incumbent:
                on_incumbent(result, score)

    # A structural seed gives CP-SAT an immediate valid incumbent rather than
    # spending most of a short request budget rediscovering basic feasibility.
    warm_deadline = min(deadline, time.perf_counter() + request.get("warmMs", 0) / 1000)
    recipe = json.loads(Path(__file__).with_name("duel_skeletons.json").read_text()).get(str(size), []) if request.get("warmMs", 0) else []
    rng = random.Random(request.get("seed", 1))
    while time.perf_counter() < warm_deadline and not cancelled.is_set():
        permutations = [rng.sample(range(size), size), rng.sample(range(size), size)]
        games = [{"round": g["round"], "home": sorted(permutations[0][p] for p in g["home"]), "away": sorted(permutations[1][p] for p in g["away"])} for g in recipe]
        count_vector = [0] * game_count
        ps = []
        for game in games:
            g = game_index(game)
            count_vector[g] += 1; ps.append(probabilities[g])
        if any(count and not allowed[g] for g, count in enumerate(count_vector)) or not games or max(count_vector) > 1 or max(max(p, 1 - p) for p in ps) > upper + EPS:
            continue
        # Recipes meet 2/2. Stricter partner caps need a separate check.
        pc = [[0] * len(edges), [0] * len(edges)]
        for game in games:
            for side, key in enumerate(("home", "away")):
                pc[side][edge_indices[tuple(game[key])]] += 1
        if any(c > partner_cap for row in pc for c in row):
            continue
        result = {"games": games, "forecast": forecast(ps, games_per_fixture), "worstFavorite": max(max(p, 1 - p) for p in ps)}
        if balanced(result["forecast"]):
            keep(result)
            if first_only:
                break
    if best:
        games_by_round = {}
        for game in best["games"]:
            games_by_round.setdefault(game["round"], []).append(game)
        if size % 2:
            round_indices = {r: next(p for p in range(size) if all(p not in g["home"] for g in games))
                             for r, games in games_by_round.items()}
        else:
            order = sorted(games_by_round, key=lambda r: min(map(game_index, games_by_round[r])))
            round_indices = {r: i for i, r in enumerate(order)}
        hint = {(round_indices[game["round"]], game_index(game)) for game in best["games"]}
        for key, variable in variables.items():
            model.add_hint(variable, int(key in hint))
        if profile == "primary":
            model.add(worst <= ranks[best["worstFavorite"]])

    class Incumbents(cp_model.CpSolverSolutionCallback):
        def on_solution_callback(self):
            result = candidate(self.value)
            if balanced(result["forecast"]):
                keep(result)
                if first_only:
                    self.stop_search()

    solver_status = "UNKNOWN"
    optimal = False
    best_bound = None
    while time.perf_counter() < deadline and not cancelled.is_set() and not (first_only and best):
        solver = cp_model.CpSolver()
        solver.parameters.max_time_in_seconds = max(.001, deadline - time.perf_counter())
        solver.parameters.num_search_workers = request.get("workers", 1)
        solver.parameters.random_seed = int(request.get("seed", 1)) % 2_147_483_647
        # Presolve can overrun a short wall-time limit before search begins.
        # Interactive requests use structural hints and skip that unbounded work.
        solver.parameters.cp_model_presolve = request.get("presolve", True)
        finished = threading.Event()
        def watch():
            while not finished.wait(.1):
                if cancelled.is_set():
                    solver.stop_search(); return
        watcher = threading.Thread(target=watch, daemon=True)
        watcher.start()
        try:
            status = solver.solve(model, Incumbents())
        finally:
            finished.set(); watcher.join()
        attempts += 1
        branches += solver.num_branches
        conflicts += solver.num_conflicts
        solver_status = solver.status_name(status)
        if status == cp_model.MODEL_INVALID:
            raise ValueError(solver.solution_info())
        if status in (cp_model.INFEASIBLE, cp_model.UNKNOWN):
            break
        if profile == "primary":
            best_bound = levels[max(0, min(len(levels) - 1, math.ceil(solver.best_objective_bound - EPS)))]
        result = candidate(solver.value)
        if balanced(result["forecast"]):
            keep(result)
            if status != cp_model.OPTIMAL:
                break
            if profile == "variety" and proved == 0:
                pair_upper_bound = -solver.value(objectives[0]) // (2 * size)
            model.add(objectives[proved] == solver.value(objectives[proved]))
            proved += 1
            if proved == len(objectives):
                optimal = True; break
            model.minimize(objectives[proved])
            continue
        # Season odds depend on the game multiset, not the round arrangement.
        # Exclude every arrangement of this rejected multiset, then re-solve.
        model.add_forbidden_assignments(counts, [[solver.value(count) for count in counts]])
        rejected += 1
    return {"name": request.get("name"), "ortoolsVersion": ortools.__version__, "formulationVersion": 3,
            "workers": request.get("workers", 1), "buildMs": build_ms,
            "elapsedMs": (time.perf_counter() - started) * 1000,
            "firstBalancedMs": first_balanced_ms, "optimal": optimal,
            "status": "OPTIMAL" if optimal else "FEASIBLE" if best else "INFEASIBLE" if solver_status == "INFEASIBLE" else "UNKNOWN",
            "solverStatus": solver_status, "bestBound": best_bound,
            "attempts": attempts, "rejectedForSeasonBalance": rejected,
            "branches": branches, "conflicts": conflicts,
            "variables": len(variables), "solution": best, "rank": best_rank, "pairUpperBound": pair_upper_bound}


if __name__ == "__main__":
    for line in sys.stdin:
        request = json.loads(line)
        print(json.dumps(solve(request)), flush=True)
