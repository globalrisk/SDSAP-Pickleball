"""Free Style CP-SAT preview generation. All player IDs are league roster members."""
from collections import Counter, defaultdict
from dataclasses import dataclass
from itertools import combinations, product
import math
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

    @property
    def balance_band(self):
        # Sub-percentage differences must not force identical partnerships
        # all season. Hard probability limits always use the unrounded value.
        return math.floor(self.imbalance * 100)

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
    for pairs, key, weight in ((partnerships, "maxPartnerMeetings", 12),
                               (opponents, "maxOpponentMeetings", 3)):
        maximum = min(settings.get(key) or 12, base + bool(extra))
        for occurrences in pairs.values():
            meetings = sum(occurrences)
            model.add(meetings <= maximum)
            if quality and maximum > 1:
                # The third meeting costs twice as much as the second, and so on.
                cost = model.new_int_var(0, maximum * (maximum - 1) // 2, "")
                for n in range(1, maximum):
                    model.add(cost >= n * meetings - n * (n + 1) // 2)
                penalties.append(weight * cost)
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
    """Find a feasible ceiling, then tighten it using monotone feasibility probes.

    Each game can always have its own round, so this smaller model decides
    true feasibility independently of the court and rest objective.
    """
    total = settings["matchCount"]
    maximum = math.ceil(total * 4 / len(roster))
    low, high = 0, len(options)
    end = min(high, 4 * len(roster))
    best = None
    while low < high and time.perf_counter() < deadline:
        model = cp_model.CpModel()
        counts = {game: model.new_int_var(0, maximum, "") for game in options[:end]}
        add_counts(model, roster, settings, counts)
        status, solver = run(model, deadline, seed, first_solution=True)
        if status == cp_model.INFEASIBLE:
            low = end
            if low == len(options):
                return "INFEASIBLE", None
        elif status in (cp_model.FEASIBLE, cp_model.OPTIMAL):
            best = [game for game, count in counts.items() for _ in range(solver.value(count))]
            worst = max(game.balance_band for game in best)
            high = next(i for i, game in enumerate(options) if game.balance_band >= worst)
        else:
            break
        end = (low + high + 1) // 2 if best else min(end * 2, high)

    if best is None:
        return "UNKNOWN", None
    return "OPTIMAL" if low >= high else "FEASIBLE", best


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
    """Prefer full courts when many games share the same balance score.

    Pick the least-used players first, then cover each round with disjoint
    games. A failed greedy attempt says nothing about feasibility.
    """
    appearances = Counter()
    partners = Counter()
    opponents = Counter()
    by_player = defaultdict(list)
    for game in eligible:
        for player in game.players:
            by_player[player].append(game)

    def rank(game):
        partner_cost = partners[game.home] + partners[game.away]
        opponent_cost = sum(opponents[frozenset(edge)] for edge in product(game.home, game.away))
        return 4 * partner_cost + opponent_cost, game.history

    def cover(available):
        if not available:
            return []
        player = min(available, key=lambda p: len(by_player[p]))
        choices = [game for game in by_player[player] if available.issuperset(game.players)]
        for game in sorted(choices, key=rank):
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
        remaining -= len(slot)
        for game in slot:
            appearances.update(game.players)
            partners.update((game.home, game.away))
            opponents.update(frozenset(edge) for edge in product(game.home, game.away))
    return schedule

def rest_penalties(model, roster, rounds, appearances, used):
    longest = model.new_int_var(0, rounds, "longest_wait")
    penalties = [8 * longest]
    for player in roster:
        previous, wait = 0, 0
        for r in range(rounds):
            playing = model.new_bool_var("")
            model.add(playing == sum(appearances[player, r]))
            if r:
                consecutive = model.new_bool_var("")
                model.add(consecutive >= previous + playing - 1)
                penalties.append(2 * consecutive)
            idle = model.new_int_var(0, r + 1, "")
            model.add(idle == 0).only_enforce_if(playing)
            model.add(idle == wait + 1).only_enforce_if([playing.Not(), used[r]])
            model.add(idle == 0).only_enforce_if(used[r].Not())
            model.add(longest >= idle)
            wait, previous = idle, playing
    return penalties


def refine(roster, settings, eligible, incumbent, deadline, seed):
    """Optimize rotation, balance and court use together under the incumbent ceiling."""
    total = settings["matchCount"]
    rounds = len(incumbent)
    courts = settings["courtCount"]
    # Bound the Boolean matrix for large ties, especially all-new rosters with
    # identical ratings. A restricted search can never certify global optimality.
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
        count = model.new_int_var(0, min(12, rounds), "")
        model.add(count == sum(slots))
        counts[game] = count

    for r in range(rounds):
        size = sum(by_round[r])
        model.add(size <= courts * used[r])
        model.add(size >= used[r])
        if r:
            model.add(used[r] <= used[r - 1])
    penalties = add_counts(model, roster, settings, counts, quality=True)
    penalties.extend(rest_penalties(model, roster, rounds, appearances, used))
    penalties.extend(round_used * 16 for round_used in used)
    penalties.extend(round(game.imbalance * 200) * count for game, count in counts.items())
    # Two partnerships per game, each with at most three previous seasons.
    history = sum(game.history * count for game, count in counts.items())
    model.minimize(sum(penalties) * (6 * total + 1) + history)
    status, solver = run(model, deadline, seed)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return incumbent, False
    schedule = [[game for game, slots in assignments.items() if solver.value(slots[r])]
                for r in range(rounds) if solver.value(used[r])]
    complete = len(chosen) == len(eligible) and rounds == total
    return schedule, status == cp_model.OPTIMAL and complete


def solve(roster, pool, settings, history, *, seed, deadline):
    remaining = deadline - time.perf_counter()
    if remaining <= 0:
        return {"status": "UNKNOWN", "games": []}
    randomizer = random.Random(seed)
    options = list(candidates(sorted(roster), pool, settings, history))
    if not options:
        return {"status": "INFEASIBLE", "games": []}
    randomizer.shuffle(options)
    options.sort(key=lambda game: game.imbalance)
    status, games = select_games(roster, settings, options, deadline - remaining * .45, seed)
    if not games:
        return {"status": status, "games": []}

    worst = max(game.balance_band for game in games)
    eligible = [game for game in options if game.balance_band <= worst]
    randomizer.shuffle(eligible)
    randomizer.shuffle(games)
    schedule = packed_seed(roster, settings, eligible, randomizer,
                           min(deadline, time.perf_counter() + .3))
    if not schedule:
        schedule = pack(games, settings["courtCount"])
    schedule, proven = refine(roster, settings, eligible, schedule, deadline, seed)
    games_payload = []
    game_id = 1
    for r, slot in enumerate(schedule, 1):
        for game in slot:
            games_payload.append(game.payload(game_id, r))
            game_id += 1
    return {"status": "OPTIMAL" if proven and status == "OPTIMAL" else "FEASIBLE",
            "games": games_payload}
