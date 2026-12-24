"""Free Style CP-SAT preview generation. All player IDs are league roster members."""
from collections import Counter, defaultdict
from dataclasses import dataclass
from itertools import combinations, islice, product
import random
import time

from ortools.sat.python import cp_model

from server.solver_common import lineup_probability


@dataclass(frozen=True)
class Game:
    home: tuple
    away: tuple
    imbalance: float
    history: int

    @property
    def players(self):
        return self.home + self.away

    def payload(self, game_id, number):
        return {"id": game_id, "round": number, "homePoolPlayerIds": list(self.home), "awayPoolPlayerIds": list(self.away)}


def candidates(roster, pool, settings, history):
    gap = settings.get("maxRatingDifference")
    cap = settings.get("maxMatchProbability")
    for four in combinations(roster, 4):
        ratings = [pool[player]["rating"] for player in four]
        if gap is not None and max(ratings) - min(ratings) > gap:
            continue
        for partner in four[1:]:
            home = (four[0], partner)
            away = tuple(p for p in four if p not in home)
            imbalance = abs(lineup_probability(pool, home, away) - .5)
            # SQL uses the same CDF approximation, with a small tolerance at 50%.
            if cap is not None and imbalance + .5 > cap + 2e-8:
                continue
            penalty = sum(history.get(frozenset(pair), 0) for pair in (home, away))
            yield Game(home, away, imbalance, penalty)


def add_counts(model, roster, settings, counts, quality=False):
    total = settings["matchCount"]
    base, extra = divmod(total * 4, len(roster))
    appearances = defaultdict(list)
    partnerships = defaultdict(list)
    opponents = defaultdict(list)
    for game, count in counts.items():
        for player in game.players:
            appearances[player].append(count)
        for pair in (game.home, game.away):
            partnerships[pair].append(count)
        for pair in product(game.home, game.away):
            opponents[tuple(sorted(pair))].append(count)

    model.add(sum(counts.values()) == total)
    for player in roster:
        model.add_linear_constraint(sum(appearances[player]), base, base + bool(extra))

    penalties = []
    for pairs, key in ((partnerships, "maxPartnerMeetings"),
                       (opponents, "maxOpponentMeetings")):
        maximum = min(settings.get(key) or 12, base + bool(extra))
        for occurrences in pairs.values():
            meetings = sum(occurrences)
            model.add(meetings <= maximum)
            if quality and maximum > 1:
                # The third meeting costs twice as much as the second, and so on.
                cost = model.new_int_var(0, maximum * (maximum - 1) // 2, "")
                for n in range(1, maximum):
                    model.add(cost >= n * meetings - n * (n + 1) // 2)
                repeat = model.new_int_var(0, maximum - 1, "")
                model.add_max_equality(repeat, [0, meetings - 1])
                penalties.append((repeat, cost))
    return penalties


def run(model, deadline, seed, *, first_solution=False):
    remaining = deadline - time.perf_counter()
    if remaining <= 0:
        return cp_model.UNKNOWN, None
    solver = cp_model.CpSolver()
    solver.parameters.num_workers = 2
    solver.parameters.random_seed = seed
    solver.parameters.max_time_in_seconds = remaining
    solver.parameters.stop_after_first_solution = first_solution
    status = solver.solve(model)
    if status == cp_model.MODEL_INVALID:
        raise ValueError(model.validate())
    return status, solver


def select_games(roster, settings, options, deadline, seed):
    """Fallback when a full packing was not found. Only hard limits apply."""
    model = cp_model.CpModel()
    counts = {game: model.new_bool_var("") for game in options}
    add_counts(model, roster, settings, counts)
    status, solver = run(model, deadline, seed, first_solution=True)
    if status in (cp_model.FEASIBLE, cp_model.OPTIMAL):
        return "FEASIBLE", [game for game, count in counts.items() if solver.value(count)]
    return ("INFEASIBLE" if status == cp_model.INFEASIBLE else "UNKNOWN"), None


def pack(games, courts):
    """Construct a conflict-free incumbent before spending time on quality."""
    schedule = []
    occupants = []
    for game in games:
        for index, players in enumerate(occupants):
            if len(schedule[index]) < courts and players.isdisjoint(game.players):
                schedule[index].append(game)
                players.update(game.players)
                break
        else:
            schedule.append([game])
            occupants.append(set(game.players))
    return schedule


def packed_seed(roster, settings, eligible, randomizer, deadline):
    """Build full rounds while keeping appearance counts within one game."""
    appearances = Counter()
    played = set()
    partners = Counter()
    opponents = Counter()
    by_player = defaultdict(list)
    for game in eligible:
        for player in game.players:
            by_player[player].append(game)

    def rank(game):
        meetings = [partners[game.home], partners[game.away]]
        meetings.extend(opponents[frozenset(edge)] for edge in product(game.home, game.away))
        return sum(n > 0 for n in meetings), sum(meetings), game.imbalance, game.history

    def ranked_choices(player, available):
        # Candidates are shuffled. Rank small batches so large rosters can
        # get a valid seed quickly, retaining all choices for backtracking.
        choices = (game for game in by_player[player]
                   if available.issuperset(game.players) and game not in played)
        while batch := list(islice(choices, 64)):
            yield from sorted(batch, key=rank)

    def cover(available):
        if not available:
            return []
        player = min(available, key=lambda p: len(by_player[p]))
        for game in ranked_choices(player, available):
            if time.perf_counter() >= deadline:
                return None
            if any(partners[side] >= (settings.get("maxPartnerMeetings") or 12)
                   for side in (game.home, game.away)):
                continue
            if any(opponents[frozenset(pair)] >= (settings.get("maxOpponentMeetings") or 12)
                   for pair in product(game.home, game.away)):
                continue
            tail = cover(available.difference(game.players))
            if tail is not None:
                return [game, *tail]
        return None

    remaining = settings["matchCount"]
    schedule = []
    order = list(roster)
    while remaining:
        randomizer.shuffle(order)
        order.sort(key=lambda p: appearances[p])
        slot = cover(set(order[:4 * min(remaining, settings["courtCount"])]))
        if not slot:
            return None
        schedule.append(slot)
        played.update(slot)
        remaining -= len(slot)
        for game in slot:
            appearances.update(game.players)
            partners.update((game.home, game.away))
            opponents.update(frozenset(edge) for edge in product(game.home, game.away))
    return schedule


def schedule_score(schedule):
    """Compare greedy and solver results in the same order, including timeouts."""
    pairs = Counter()
    balance = history = 0
    for slot in schedule:
        for game in slot:
            pairs.update([("team", game.home), ("team", game.away)])
            pairs.update(("against", frozenset(pair)) for pair in product(game.home, game.away))
            balance += round(game.imbalance * 200)
            history += game.history
    return (len(schedule), -len(pairs), sum(n * (n - 1) // 2 for n in pairs.values()), balance, history)


def refine(roster, settings, eligible, incumbent, deadline, seed):
    """Improve the best valid packing within the remaining search budget."""
    total = settings["matchCount"]
    rounds = len(incumbent)
    courts = settings["courtCount"]
    # Bound the assignment matrix on large rosters. Keep all incumbent games.
    chosen = {game for slot in incumbent for game in slot}
    limit = max(4 * len(roster), 4500 // rounds)
    for game in eligible:
        if len(chosen) >= limit:
            break
        chosen.add(game)
    model = cp_model.CpModel()
    used = [model.new_bool_var("") for _ in range(rounds)]
    by_round = defaultdict(list)
    appearances = defaultdict(list)
    counts = {}
    assignments = {}
    for game in chosen:
        slots = [model.new_bool_var("") for _ in range(rounds)]
        assignments[game] = slots
        for r, slot in enumerate(slots):
            model.add_hint(slot, int(game in incumbent[r]))
            by_round[r].append(slot)
            for player in game.players:
                appearances[player, r].append(slot)
        count = model.new_bool_var("")
        model.add(count == sum(slots))
        counts[game] = count

    for r in range(rounds):
        size = sum(by_round[r])
        model.add(size <= courts * used[r])
        model.add(size >= used[r])
        if r:
            model.add(used[r] <= used[r - 1])
    for slots in appearances.values():
        model.add_at_most_one(slots)
    penalties = add_counts(model, roster, settings, counts, quality=True)
    # Each tier dominates all lower tiers combined. Six pairs per game,
    # at most 12 appearances per player, and three historical seasons.
    repeats = sum(repeat for repeat, _ in penalties)
    concentration = sum(cost for _, cost in penalties)
    balance = sum(round(game.imbalance * 200) * count for game, count in counts.items())
    history = sum(game.history * count for game, count in counts.items())
    objective = sum(used)
    for term, bound in ((repeats, 6 * total), (concentration, 33 * total),
                        (balance, 100 * total), (history, 6 * total)):
        objective = objective * (bound + 1) + term
    model.minimize(objective)
    status, solver = run(model, deadline, seed)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return incumbent, False
    schedule = [[game for game, slots in assignments.items() if solver.value(slots[r])]
                for r in range(rounds) if solver.value(used[r])]
    # More rounds than the incumbent cannot improve the primary objective.
    complete = len(chosen) == len(eligible)
    if schedule_score(incumbent) < schedule_score(schedule):
        return incumbent, False
    return schedule, status == cp_model.OPTIMAL and complete


def solve(roster, pool, settings, history, *, seed, deadline):
    remaining = deadline - time.perf_counter()
    if remaining <= 0:
        return {"status": "UNKNOWN", "games": []}
    randomizer = random.Random(seed)
    options = list(candidates(sorted(roster), pool, settings, history))
    if len(options) < settings["matchCount"]:
        return {"status": "INFEASIBLE", "games": []}
    randomizer.shuffle(options)
    # Try multiple full packings before falling back to a feasibility model.
    seed_deadline = min(deadline - remaining * .8, time.perf_counter() + .3)
    schedule = None
    for _ in range(8):
        if time.perf_counter() >= seed_deadline:
            break
        candidate = packed_seed(roster, settings, options, randomizer, seed_deadline)
        if candidate and (not schedule or schedule_score(candidate) < schedule_score(schedule)):
            schedule = candidate
        randomizer.shuffle(options)
    if not schedule:
        status, games = select_games(roster, settings, options, deadline, seed)
        if not games:
            return {"status": status, "games": []}
        schedule = pack(games, settings["courtCount"])
    schedule, proven = refine(roster, settings, options, schedule, deadline, seed)
    schedule.sort(key=len, reverse=True)
    games_payload = []
    game_id = 1
    for r, slot in enumerate(schedule, 1):
        for game in slot:
            games_payload.append(game.payload(game_id, r))
            game_id += 1
    return {"status": "OPTIMAL" if proven else "FEASIBLE",
            "games": games_payload}
