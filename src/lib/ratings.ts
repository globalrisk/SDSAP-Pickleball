import { Rating, TrueSkill } from 'ts-trueskill'
import type { PlayerRankingRow } from '../types'

/**
 * Display scale so TrueSkill mu=25 maps to familiar ~1500 rating points.
 * Stored DB columns stay in this display space (rating ≈ mu * SCALE).
 */
export const TRUESKILL_SCALE = 60

/** Default TrueSkill mu (maps to 1500 display). */
export const TRUESKILL_MU = 25

/** Default TrueSkill sigma (25/3); maps to ~500 display RD. */
export const TRUESKILL_SIGMA = 25 / 3

/**
 * Slightly tighter start sigma for seeded players so ordinal rankings
 * aren't all near zero before anyone plays.
 */
export const INITIAL_SIGMA = TRUESKILL_SIGMA * 0.55

/** Minimum stored uncertainty in display points, keeping established ratings responsive. */
export const MIN_RATING_DEVIATION = 100

/** Earlier results retain the original rating policy when history is rebuilt. */
export const RATING_DEVIATION_FLOOR_STARTS_AT = '2026-11-04T14:25:39.000Z'

/** Dynamics factor for within-season sit-outs (TrueSkill tau ≈ sigma/100). */
const TAU = TRUESKILL_SIGMA / 100

// Tournament results always have a winner; never use the library's 10% draw default.
const ratingEnvironment = new TrueSkill(
  TRUESKILL_MU,
  TRUESKILL_SIGMA,
  TRUESKILL_MU / 6,
  TAU,
  0,
)

/** Display-point drift per idle week; a starting setting, not a fitted parameter. */
export const INACTIVITY_WEEKLY_DRIFT = 25

/** Weekly players have one week between games before absence growth begins. */
export const INACTIVITY_GRACE_DAYS = 7

/** Full TrueSkill prior ≈ 500 display points. */
export const INACTIVITY_RD_CAP = Math.round(TRUESKILL_SIGMA * TRUESKILL_SCALE)

/** Active players need this many rated matches before joining the ladder. */
export const PROVISIONAL_MATCH_COUNT = 5

/** TrueSkill's standard conservative leaderboard score (mu - 3 sigma). */
export function conservativeRating(rating: number, rd: number): number {
  return rating - 3 * rd
}

export interface SkillRating {
  /** Display-scaled TrueSkill mu */
  rating: number
  /** Display-scaled TrueSkill sigma */
  rd: number
  /** Unused by TrueSkill; kept for DB column compatibility */
  volatility: number
}

export const TRUESKILL_DEFAULTS: SkillRating = {
  rating: TRUESKILL_MU * TRUESKILL_SCALE,
  rd: INITIAL_SIGMA * TRUESKILL_SCALE,
  volatility: 0,
}

export const MIN_STARTING_RATING = 800
export const MAX_STARTING_RATING = 2500

export function isValidStartingRating(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return false
  const rating = Number(trimmed)
  return Number.isInteger(rating) && rating >= MIN_STARTING_RATING && rating <= MAX_STARTING_RATING
}

export interface DoublesMatchPlayers {
  winnerPoolIds: [string, string]
  loserPoolIds: [string, string]
  winnerScore?: number | null
  loserScore?: number | null
  matchId?: string
}

export interface RatingHistoryEntry {
  poolPlayerId: string
  matchId: string | null
  rating: number
  ratingDeviation: number
}

function toTrueSkill(rating: SkillRating): Rating {
  return new Rating(rating.rating / TRUESKILL_SCALE, rating.rd / TRUESKILL_SCALE)
}

function fromTrueSkill(rating: Rating, minimumDeviation: number): SkillRating {
  return {
    rating: rating.mu * TRUESKILL_SCALE,
    rd: Math.max(minimumDeviation, rating.sigma * TRUESKILL_SCALE),
    volatility: 0,
  }
}

export function createDefaultRatingsMap(poolIds: string[]): Map<string, SkillRating> {
  const map = new Map<string, SkillRating>()
  for (const id of poolIds) {
    map.set(id, { ...TRUESKILL_DEFAULTS })
  }
  return map
}

export function createInitialRatingsMap(
  pool: { id: string; initial_rating: number }[],
): Map<string, SkillRating> {
  const map = new Map<string, SkillRating>()
  for (const player of pool) {
    map.set(player.id, {
      rating: player.initial_rating,
      rd: INITIAL_SIGMA * TRUESKILL_SCALE,
      volatility: 0,
    })
  }
  return map
}

/**
 * Update four players after a doubles match using TrueSkill team rating.
 * Team strength determines the expected result; uncertainty determines individual credit.
 */
export function applyDoublesMatchToRatings(
  ratings: Map<string, SkillRating>,
  match: DoublesMatchPlayers,
  minimumDeviation = MIN_RATING_DEVIATION,
): void {
  const { winnerPoolIds, loserPoolIds } = match
  const participantIds = [...winnerPoolIds, ...loserPoolIds]

  for (const id of participantIds) {
    if (!ratings.has(id)) {
      ratings.set(id, { ...TRUESKILL_DEFAULTS })
    }
  }

  // Normalize legacy ratings before learning, as well as flooring the output.
  const participantRating = (id: string) => {
    const rating = ratings.get(id)!
    return toTrueSkill({ ...rating, rd: Math.max(minimumDeviation, rating.rd) })
  }
  const winners = winnerPoolIds.map(participantRating)
  const losers = loserPoolIds.map(participantRating)

  const [newWinners, newLosers] = ratingEnvironment.rate([winners, losers])

  winnerPoolIds.forEach((id, index) => {
    ratings.set(id, fromTrueSkill(newWinners[index]!, minimumDeviation))
  })
  loserPoolIds.forEach((id, index) => {
    ratings.set(id, fromTrueSkill(newLosers[index]!, minimumDeviation))
  })
}

/** Increase sigma for players who sat out a rating period (round). */
export function applyInactivityToPlayers(
  ratings: Map<string, SkillRating>,
  playerIds: Iterable<string>,
): void {
  const tauDisplay = TAU * TRUESKILL_SCALE
  for (const playerId of playerIds) {
    const current = ratings.get(playerId)
    if (!current) continue
    ratings.set(playerId, {
      ...current,
      rd: Math.sqrt(current.rd * current.rd + tauDisplay * tauDisplay),
    })
  }
}

/** Grow variance for additional idle weeks, without changing estimated skill. */
export function inactivityRatingDeviation(rd: number, additionalIdleWeeks: number): number {
  if (!Number.isFinite(additionalIdleWeeks) || additionalIdleWeeks <= 0) return rd
  return Math.min(INACTIVITY_RD_CAP, Math.hypot(rd, INACTIVITY_WEEKLY_DRIFT * Math.sqrt(additionalIdleWeeks)))
}

/**
 * Apply all completed matches in one round.
 * Matches are rated from a shared pre-round snapshot (simultaneous round).
 * Non-participants get sigma inflation.
 */
export function applyRatingPeriod(
  ratings: Map<string, SkillRating>,
  matches: DoublesMatchPlayers[],
  seasonPoolIds: string[],
  onMatchRated?: (
    match: DoublesMatchPlayers,
    participantRatings: Map<string, SkillRating>,
  ) => void,
): void {
  if (matches.length === 0) {
    applyInactivityToPlayers(ratings, seasonPoolIds)
    return
  }

  const snapshots = new Map<string, SkillRating>()
  for (const id of seasonPoolIds) {
    const current = ratings.get(id) ?? { ...TRUESKILL_DEFAULTS }
    snapshots.set(id, { ...current })
    if (!ratings.has(id)) {
      ratings.set(id, { ...current })
    }
  }

  for (const match of matches) {
    for (const id of [...match.winnerPoolIds, ...match.loserPoolIds]) {
      if (!snapshots.has(id)) {
        const current = ratings.get(id) ?? { ...TRUESKILL_DEFAULTS }
        snapshots.set(id, { ...current })
      }
    }
  }

  const participants = new Set<string>()
  const working = new Map(snapshots)

  for (const match of matches) {
    const local = new Map(snapshots)
    applyDoublesMatchToRatings(local, match)
    const participantRatings = new Map<string, SkillRating>()
    for (const id of [...match.winnerPoolIds, ...match.loserPoolIds]) {
      participants.add(id)
      const updated = local.get(id)!
      working.set(id, updated)
      participantRatings.set(id, updated)
    }
    onMatchRated?.(match, participantRatings)
  }

  for (const [id, value] of working) {
    ratings.set(id, value)
  }

  const inactive = seasonPoolIds.filter((id) => !participants.has(id))
  applyInactivityToPlayers(ratings, inactive)
}

export function teamWinProbability(
  homePlayers: SkillRating[],
  awayPlayers: SkillRating[],
): number | null {
  if (homePlayers.length === 0 || awayPlayers.length === 0) return null
  return ratingEnvironment.winProbability(
    homePlayers.map(toTrueSkill),
    awayPlayers.map(toTrueSkill),
  )
}

export function buildRankingRows(
  pool: {
    id: string
    name: string
    avatar_url?: string | null
    status?: 'active' | 'inactive'
    rating: number
    rating_deviation: number
    volatility: number
  }[],
  matchesPlayedByPlayer: ReadonlyMap<string, number> = new Map(),
): PlayerRankingRow[] {
  const sorted = [...pool].sort((a, b) => {
    const aStatus = a.status === 'inactive' ? 'inactive' : 'active'
    const bStatus = b.status === 'inactive' ? 'inactive' : 'active'
    const aProvisional = (matchesPlayedByPlayer.get(a.id) ?? 0) < PROVISIONAL_MATCH_COUNT
    const bProvisional = (matchesPlayedByPlayer.get(b.id) ?? 0) < PROVISIONAL_MATCH_COUNT
    const aGroup = aStatus === 'inactive' ? 2 : aProvisional ? 1 : 0
    const bGroup = bStatus === 'inactive' ? 2 : bProvisional ? 1 : 0
    if (aGroup !== bGroup) return aGroup - bGroup
    if (b.rating !== a.rating) return b.rating - a.rating
    return a.name.localeCompare(b.name)
  })

  let ladderRank = 0
  return sorted.map((player) => {
    const status = player.status === 'inactive' ? 'inactive' : 'active'
    const matchesPlayed = matchesPlayedByPlayer.get(player.id) ?? 0
    const provisional = matchesPlayed < PROVISIONAL_MATCH_COUNT
    const ranked = status === 'active' && !provisional
    if (ranked) ladderRank += 1
    return {
    rank: ranked ? ladderRank : null,
    id: player.id,
    name: player.name,
    ...(player.avatar_url ? { avatarUrl: player.avatar_url } : {}),
    status,
    rating: player.rating,
    ratingDeviation: player.rating_deviation,
    conservativeRating: conservativeRating(player.rating, player.rating_deviation),
    matchesPlayed,
    provisional,
    volatility: player.volatility,
    title: null,
  }})
}

export function roundRating(value: number): number {
  return Math.round(value)
}
