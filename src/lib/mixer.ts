import { mixerPlayers } from './mixerPlayers'
import type { PoolPlayer } from '../types'
import { teamWinProbability } from './ratings'

export interface MixerSettings {
  courtCount: number
  matchCount: number
  maxPartnerMeetings: number | null
  maxOpponentMeetings: number | null
  maxMatchProbability: number | null
  maxRatingDifference: number | null
}

export const MIXER_PLAN_VERSION = 1

export interface MixerGame {
  id: number
  round: number
  homePoolPlayerIds: string[]
  awayPoolPlayerIds: string[]
}

export interface MixerPlan {
  version: number
  settings: MixerSettings
  rosterIds: string[]
  games: MixerGame[]
}

export function mixerDistribution(size: number, matches: number) {
  const base = Math.floor(4 * matches / size)
  const extra = 4 * matches % size
  const min = Math.ceil(size / 4)
  const max = size * 3
  const equal = Array.from({ length: max - min + 1 }, (_, i) => min + i)
    .filter(count => 4 * count % size === 0)
  return { base, extra, min, max, equal }
}

export const mixerLimits = ['maxPartnerMeetings', 'maxOpponentMeetings', 'maxMatchProbability', 'maxRatingDifference'] as const

export function mixerMetrics(plan: MixerPlan, pool: PoolPlayer[]) {
  const roster = new Map(pool.map(player => [player.id, player]))
  const appearances = new Map(plan.rosterIds.map(id => [id, new Set<number>()]))
  const partners = new Map<string, number>()
  const opponents = new Map<string, number>()
  const courts = new Map<number, number>()
  const favorites: number[] = []
  const spreads: number[] = []
  function meeting(counts: Map<string, number>, a: string, b: string) {
    const key = [a, b].sort().join(':')
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  function skill(id: string) {
    const player = roster.get(id)
    if (!player || !appearances.has(id)) throw new Error('MIXER_INVALID')
    return { rating: player.rating, rd: player.rating_deviation, volatility: 0 }
  }
  for (const { round, homePoolPlayerIds: home, awayPoolPlayerIds: away } of plan.games) {
    const ids = [...home, ...away]
    if (!Number.isInteger(round) || round < 1 || round > plan.games.length ||
      home.length !== 2 || away.length !== 2 || new Set(ids).size !== 4) throw new Error('MIXER_INVALID')
    courts.set(round, (courts.get(round) ?? 0) + 1)
    const ratings = ids.map(id => skill(id).rating)
    spreads.push(Math.max(...ratings) - Math.min(...ratings))
    const p = teamWinProbability(home.map(skill), away.map(skill))
    if (p == null || !Number.isFinite(p)) throw new Error('MIXER_INVALID')
    favorites.push(Math.max(p, 1 - p))
    for (const id of ids) {
      const rounds = appearances.get(id)!
      if (rounds.has(round)) throw new Error('MIXER_CONFLICT')
      rounds.add(round)
    }
    meeting(partners, home[0]!, home[1]!)
    meeting(partners, away[0]!, away[1]!)
    for (const a of home) for (const b of away) meeting(opponents, a, b)
  }
  const rounds = Math.max(0, ...courts.keys())
  const players = mixerPlayers(plan.rosterIds, plan.games).map(player => {
    const played = appearances.get(player.id)!
    let running = 0, resting = 0, longestRun = 0, longestRest = 0, doubleRests = 0
    for (let round = 1; round <= rounds; round++) {
      if (played.has(round)) {
        resting = 0
        longestRun = Math.max(longestRun, ++running)
      } else {
        running = 0
        longestRest = Math.max(longestRest, ++resting)
        if (resting >= 2) doubleRests++
      }
    }
    return { ...player, longestRun, longestRest, doubleRests }
  })
  const slots = rounds * plan.settings.courtCount
  const mean = (key: 'teammates' | 'opponents') =>
    players.reduce((sum, player) => sum + player[key].size, 0) / Math.max(1, players.length)
  return {
    players, rounds, favorites, spreads, partners, opponents,
    longestRun: Math.max(0, ...players.map(p => p.longestRun)),
    longestRest: Math.max(0, ...players.map(p => p.longestRest)),
    doubleRests: players.reduce((total, p) => total + p.doubleRests, 0),
    maxCourts: Math.max(0, ...courts.values()),
    utilization: slots ? plan.games.length / slots : 0,
    unused: slots - plan.games.length,
    avgTeammates: mean('teammates'),
    avgOpponents: mean('opponents'),
    average: favorites.reduce((sum, value) => sum + value, 0) / favorites.length,
    maxPartnerMeetings: Math.max(0, ...partners.values()),
    maxOpponentMeetings: Math.max(0, ...opponents.values()),
    maxMatchProbability: Math.max(0, ...favorites),
    maxRatingDifference: Math.max(0, ...spreads),
  }
}

export function isValidMixerSettings(size: number, settings: MixerSettings): boolean {
  if (!Number.isInteger(size) || size < 5 || size > 16) return false
  const { min, max } = mixerDistribution(size, settings.matchCount)
  if (!Number.isInteger(settings.matchCount) || settings.matchCount < min || settings.matchCount > max) return false
  if (!Number.isInteger(settings.courtCount) || settings.courtCount < 1 || settings.courtCount > Math.floor(size / 4)) return false
  for (const key of ['maxPartnerMeetings', 'maxOpponentMeetings'] as const) {
    const value = settings[key]
    if (value != null && (!Number.isInteger(value) || value < 1 || value > 12)) return false
  }
  if (settings.maxMatchProbability != null && (!Number.isFinite(settings.maxMatchProbability) || settings.maxMatchProbability < 0.5 || settings.maxMatchProbability > 1)) return false
  if (settings.maxRatingDifference != null && (!Number.isFinite(settings.maxRatingDifference) || settings.maxRatingDifference < 0)) return false
  return true
}

export function mixerMatchupKey(game: Pick<MixerGame, 'homePoolPlayerIds' | 'awayPoolPlayerIds'>) {
  const pairs = [game.homePoolPlayerIds, game.awayPoolPlayerIds]
    .map(side => JSON.stringify([...side].sort()))
  return JSON.stringify(pairs.sort())
}

export function validateMixerPlan(plan: MixerPlan, pool: PoolPlayer[]) {
  const { version, settings, games, rosterIds } = plan
  const size = rosterIds.length
  const { base, extra } = mixerDistribution(size, settings.matchCount)
  if (version !== MIXER_PLAN_VERSION || !isValidMixerSettings(size, settings) ||
    new Set(rosterIds).size !== size || games.length !== settings.matchCount ||
    games.some((game, index) => game.id !== index + 1)) throw new Error('MIXER_INVALID')
  if (new Set(games.map(mixerMatchupKey)).size !== games.length) throw new Error('MIXER_DUPLICATE')
  const metrics = mixerMetrics(plan, pool)
  if (metrics.maxCourts > settings.courtCount ||
    metrics.players.some(p => p.games < base || p.games > base + Number(extra > 0)) ||
    mixerLimits.some(key => settings[key] != null && metrics[key] > settings[key] + 2e-8)) {
    throw new Error('MIXER_INVALID')
  }
  return metrics
}
