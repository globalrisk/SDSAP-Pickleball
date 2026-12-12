"""Complete rounds and bounded exact scheduling for squads of four to six."""
from itertools import combinations
import time

from server.duel_prefilter import enough_flow
from server.duel_solver import EPS, balanced, matchup_contacts, rating_difference_mask, schedule_solution, variety_rank


def complete_rounds(size, settings, probabilities, ratings):
    """Build legal rounds, grouped by home bye when squad size is odd.

    Each round stores its away bye (zero for even squads) and game indices.
    Picking the first remaining home player keeps round permutations out of
    the enumeration. A round uses every player except the designated byes.
    """
    edges = list(combinations(range(size), 2))
    width = len(edges)
    masks = [(1 << i) | (1 << j) for i, j in edges]
    full = (1 << size) - 1
    rating_allowed = rating_difference_mask(size, settings, ratings)
    ceiling = settings.get("maxMatchProbability", .65)
    choices = [[] for _ in range(size)]
    for game, probability in enumerate(probabilities):
        if rating_allowed[game] and max(probability, 1 - probability) <= ceiling + EPS:
            h, a = divmod(game, width)
            choices[edges[h][0]].append((masks[h], masks[a], game))

    def enumerate_rounds(home, away, games):
        if not home:
            yield away, games
            return
        player = (home & -home).bit_length() - 1
        for home_mask, away_mask, game in choices[player]:
            if home_mask & home == home_mask and away_mask & away == away_mask:
                yield from enumerate_rounds(home ^ home_mask, away ^ away_mask, (*games, game))

    if size % 2:
        return [list(enumerate_rounds(full ^ (1 << bye), full, ())) for bye in range(size)]
    return [list(enumerate_rounds(full, full, ()))]


def rounds_can_cover_season(size, rounds):
    if size % 2 == 0:
        return len(rounds[0]) >= size - 1
    # Every home bye needs a different away bye. Match byes before considering
    # conflicts between the actual games in those rounds.
    arcs = [(home, away.bit_length() - 1, 1)
            for home, group in enumerate(rounds) for away in {bye for bye, _ in group}]
    return enough_flow([1] * size, [1] * size, arcs, size)


def search_rounds(size, settings, probabilities, rounds, history, deadline, cancelled):
    """Return the best visited schedule and whether the search finished."""
    edges = list(combinations(range(size), 2))
    contacts = matchup_contacts(size, edges)
    caps = ([settings["maxPartnerMeetings"] or size - 1] * (2 * len(edges))
            + [settings["maxOpponentMeetings"] or size - 1] * (size * size))
    meetings = [0] * len(caps)
    costs = [max(p, 1 - p) for p in probabilities]
    groups = sorted(rounds, key=len)
    odd = size % 2
    round_count = size if odd else size - 1
    used = set()
    selected = []
    best = best_rank = None
    visited = 0
    games_per_fixture = settings.get("gamesPerFixture", 1)

    def visit(depth, first, away_byes):
        nonlocal best, best_rank, visited
        # Check periodically to keep tight inner loops cheap.
        visited += 1
        if visited % 64 == 1 and (cancelled.is_set() or time.perf_counter() >= deadline):
            return False
        if depth == round_count:
            rank = variety_rank(size, edges, meetings, [costs[game] for _, game in selected], history)
            if best_rank is None or rank < best_rank:
                solution = schedule_solution(edges, selected, probabilities, games_per_fixture)
                if balanced(solution["forecast"]):
                    best, best_rank = solution, rank
            return True

        group = groups[depth] if odd else groups[0]
        end = len(group) if odd else len(group) - (round_count - depth - 1)
        for index in range(first, end):
            away_bye, games = group[index]
            if away_bye & away_byes or any(game in used for game in games):
                continue
            # The matches in one round have disjoint players and contacts.
            round_contacts = [contact for game in games for contact in contacts[game]]
            if any(meetings[contact] == caps[contact] for contact in round_contacts):
                continue
            for contact in round_contacts:
                meetings[contact] += 1
            used.update(games)
            selected.extend((depth, game) for game in games)
            if not visit(depth + 1, 0 if odd else index + 1, away_byes | away_bye):
                return False
            del selected[-len(games):]
            used.difference_update(games)
            for contact in round_contacts:
                meetings[contact] -= 1
        return True

    complete = visit(0, 0, 0)
    return best, best_rank, complete
