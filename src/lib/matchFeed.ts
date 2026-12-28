import type { MatchWithTeams, Season, StandingRow } from '../types'
import { resolveMatchLineups } from './playerMatches'
import { mixerRecommendations, rankAvailableMatches } from './matchRecommendation'
import { buildTournamentView } from './tournamentMode'

export function matchSides(m: MatchWithTeams, id?: string) {
  const { homeIds, awayIds } = resolveMatchLineups(m)
  const home = { ids: homeIds, team: m.home_team, score: m.home_score, won: m.winner_team_id === m.home_team_id }
  const away = { ids: awayIds, team: m.away_team, score: m.away_score, won: m.winner_team_id === m.away_team_id }
  const swapped = Boolean(id && awayIds.includes(id))
  const [left, right] = swapped ? [away, home] : [home, away]
  const personal = !!id && left.ids.includes(id)
  if (personal) left.ids = [id, ...left.ids.filter(other => other !== id)]
  return { left, right, personal, swapped }
}

export function orientedMatch(match: MatchWithTeams, id: string): MatchWithTeams {
  const { left, right, personal, swapped } = matchSides(match, id)
  if (!personal) return match
  const players = left.team.players?.slice().sort((a,b) =>
    Number(b.pool_player_id === id) - Number(a.pool_player_id === id))
  return {
    ...match,
    home_team: { ...left.team, players },
    home_team_id: left.team.id,
    home_pool_player_ids: left.ids,
    home_score: left.score,
    away_team: right.team,
    away_team_id: right.team.id,
    away_pool_player_ids: right.ids,
    away_score: right.score,
    ...(match.home_win_probability != null
      ? { home_win_probability: swapped ? 1 - match.home_win_probability : match.home_win_probability }
      : {}),
  }
}

export function progress(matches: MatchWithTeams[]) {
  const active = matches.filter(m => m.status !== 'cancelled')
  const done = active.filter(m => m.status !== 'scheduled').length
  return { done, total: active.length, percent: active.length ? Math.round(100 * done / active.length) : 0 }
}

// Rank the entire schedule before applying any player or status filters.
export function matchFeed(matches: MatchWithTeams[], standings: StandingRow[], season?: Season | null) {
  const view = buildTournamentView(matches)
  const suggestions = season?.format === 'mixer' ? mixerRecommendations(view, season.live_court_count ?? 1) : []
  const ranked = rankAvailableMatches(matches, standings, season?.duel_draft_plan?.settings.gamesPerFixture)
  const scheduled = new Set([...view.playing, ...(view.upNext ? [view.upNext] : []), ...suggestions, ...ranked,
    ...view.matches.filter(m => m.status === 'scheduled')])
  const results = matches.filter(m => m.status === 'completed' || m.status === 'forfeit')
    .sort((a,b) => (b.result_recorded_at ?? '').localeCompare(a.result_recorded_at ?? '')
      || b.round_number - a.round_number || a.id.localeCompare(b.id))
  return {
    scheduled: [...scheduled],
    completed: results,
    cancelled: view.matches.filter(m => m.status === 'cancelled'),
  }
}
