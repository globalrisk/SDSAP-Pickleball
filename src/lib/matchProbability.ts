import { teamWinProbability, TRUESKILL_DEFAULTS, type SkillRating } from './ratings'

interface RatedPlayer {
  rating?: number
  ratingDeviation?: number
  rating_deviation?: number
}

interface RatedTeam {
  players?: RatedPlayer[]
}

export interface MatchWinProbability {
  home: number
  away: number
}

export interface MatchProbability extends MatchWinProbability {
  homeRating: number
  awayRating: number
}

function toSkillRatings(team: RatedTeam): SkillRating[] | null {
  const players = (team.players ?? []).filter((player) =>
    Number.isFinite(player.rating),
  )
  if (players.length === 0) return null

  return players.map((player) => ({
    rating: player.rating as number,
    rd: player.ratingDeviation ?? player.rating_deviation ?? TRUESKILL_DEFAULTS.rd,
    volatility: 0,
  }))
}

function averageRating(ratings: SkillRating[]): number {
  return ratings.reduce((sum, row) => sum + row.rating, 0) / ratings.length
}

/**
 * Doubles win probability via TrueSkill team model (partner-aware).
 */
export function calculateMatchProbability(
  homeTeam: RatedTeam,
  awayTeam: RatedTeam,
): MatchProbability | null {
  const homePlayers = toSkillRatings(homeTeam)
  const awayPlayers = toSkillRatings(awayTeam)
  if (!homePlayers || !awayPlayers) return null

  const home = teamWinProbability(homePlayers, awayPlayers)
  if (home == null || !Number.isFinite(home)) return null

  return {
    home,
    away: 1 - home,
    homeRating: averageRating(homePlayers),
    awayRating: averageRating(awayPlayers),
  }
}

/**
 * Prefer the server-computed global TrueSkill win probability when available,
 * falling back to local player ratings for synthetic fixtures or unit tests.
 */
export function resolveMatchProbability(match: {
  home_win_probability?: number | null
  home_team: RatedTeam
  away_team: RatedTeam
}): MatchWinProbability | null {
  const precomputed = match.home_win_probability
  if (
    typeof precomputed === 'number' &&
    Number.isFinite(precomputed) &&
    precomputed >= 0 &&
    precomputed <= 1
  ) {
    return {
      home: precomputed,
      away: 1 - precomputed,
    }
  }

  const fallback = calculateMatchProbability(match.home_team, match.away_team)
  if (!fallback) return null
  return {
    home: fallback.home,
    away: fallback.away,
  }
}
