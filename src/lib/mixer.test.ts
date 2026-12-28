import { describe, expect, it } from 'vitest'
import type { PoolPlayer } from '../types'
import {
  MIXER_PLAN_VERSION,
  isValidMixerSettings,
  mixerDistribution,
  mixerMetrics,
  mixerMatchupKey,
  validateMixerPlan,
  type MixerPlan,
  type MixerSettings,
} from './mixer'

function makePool(count: number, ratings?: number[]): PoolPlayer[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `p${index + 1}`,
    name: `Player ${index + 1}`,
    status: 'active',
    rating: ratings?.[index] ?? 1500,
    rating_deviation: 90,
    volatility: 0.06,
    initial_rating: 1500,
    created_at: '2026-12-01T00:00:00Z',
  }))
}

const baseSettings: MixerSettings = {
  courtCount: 1,
  matchCount: 2,
  maxPartnerMeetings: 1,
  maxOpponentMeetings: 2,
  maxMatchProbability: 0.5,
  maxRatingDifference: 0,
}

function makePlan(overrides: Partial<MixerPlan> = {}): MixerPlan {
  return {
    version: MIXER_PLAN_VERSION,
    rosterIds: ['p1', 'p2', 'p3', 'p4', 'p5'],
    settings: baseSettings,
    games: [
      { id: 1, round: 1, homePoolPlayerIds: ['p1', 'p2'], awayPoolPlayerIds: ['p3', 'p4'] },
      { id: 2, round: 2, homePoolPlayerIds: ['p1', 'p3'], awayPoolPlayerIds: ['p2', 'p5'] },
    ],
    ...overrides,
  }
}

describe('mixer scheduling helpers', () => {
  it('counts overlapping rests and runs across scheduled rounds, including trailing rests', () => {
    const plan = makePlan()
    const games = [1, 2, 3, 4].map(round => ({ ...plan.games[round === 1 ? 1 : 0]!, round, id: round }))
    const metrics = mixerMetrics({ ...plan, games }, makePool(5))
    expect(metrics).toMatchObject({ longestRun: 4, longestRest: 3, doubleRests: 2 })
    expect(metrics.players.find(p => p.id === 'p5')).toMatchObject({ longestRest: 3, longestRun: 1 })
  })

  it('computes distribution and equal-time recommendations for odd and even rosters', () => {
    expect(mixerDistribution(11, 15)).toEqual({
      base: 5,
      extra: 5,
      min: 3,
      max: 33,
      equal: [11, 22, 33],
    })
    expect(mixerDistribution(11, 11)).toMatchObject({ base: 4, extra: 0 })
    expect(mixerDistribution(5, 2)).toEqual({
      base: 1,
      extra: 3,
      min: 2,
      max: 15,
      equal: [5, 10, 15],
    })
    expect(mixerDistribution(12, 15)).toMatchObject({ base: 5, extra: 0, min: 3, max: 36 })
  })

  it('validates settings bounds including optional caps', () => {
    expect(isValidMixerSettings(11, {
      courtCount: 2,
      matchCount: 15,
      maxPartnerMeetings: 2,
      maxOpponentMeetings: 3,
      maxMatchProbability: 0.65,
      maxRatingDifference: 250,
    })).toBe(true)

    expect(isValidMixerSettings(4, baseSettings)).toBe(false)
    expect(isValidMixerSettings(17, baseSettings)).toBe(false)
    expect(isValidMixerSettings(5, { ...baseSettings, matchCount: 1 })).toBe(false)
    expect(isValidMixerSettings(5, { ...baseSettings, matchCount: 16 })).toBe(false)
    expect(isValidMixerSettings(5, { ...baseSettings, courtCount: 2 })).toBe(false)
    expect(isValidMixerSettings(5, { ...baseSettings, maxPartnerMeetings: 0 })).toBe(false)
    expect(isValidMixerSettings(5, { ...baseSettings, maxOpponentMeetings: 13 })).toBe(false)
    expect(isValidMixerSettings(5, { ...baseSettings, maxMatchProbability: 0.49 })).toBe(false)
    expect(isValidMixerSettings(5, { ...baseSettings, maxRatingDifference: -1 })).toBe(false)
  })

  it('validates a valid versioned plan and returns accurate metrics', () => {
    const pool = makePool(5)
    const metrics = validateMixerPlan(makePlan(), pool)
    expect(metrics.rounds).toBe(2)
    expect(metrics.maxCourts).toBe(1)
    expect(metrics.maxPartnerMeetings).toBe(1)
    expect(metrics.maxOpponentMeetings).toBe(2)
    expect(metrics.maxMatchProbability).toBeCloseTo(0.5, 6)
    expect(metrics.maxRatingDifference).toBe(0)
    expect(metrics.utilization).toBe(1)
    expect(metrics.unused).toBe(0)
    expect(metrics.players.map(p => [p.id, p.games, p.teammates.size, p.opponents.size])).toEqual([
      ['p1', 2, 2, 4],
      ['p2', 2, 2, 3],
      ['p3', 2, 2, 3],
      ['p4', 1, 1, 2],
      ['p5', 1, 1, 2],
    ])
  })

  it('rejects repeat matchups in either order but permits new partners', () => {
    const plan = makePlan()
    const first = plan.games[0]!
    const second = plan.games[1]!
    const rematch = { ...second, homePoolPlayerIds: ['p4', 'p3'], awayPoolPlayerIds: ['p2', 'p1'] }
    expect(mixerMatchupKey(first)).toBe(mixerMatchupKey(rematch))
    expect(mixerMatchupKey(first)).not.toBe(mixerMatchupKey({
      homePoolPlayerIds: ['p1', 'p3'], awayPoolPlayerIds: ['p2', 'p4'],
    }))
    expect(() => validateMixerPlan({ ...plan, games: [first, rematch] }, makePool(5))).toThrow('MIXER_DUPLICATE')
  })

  it('rejects wrong version, bad game IDs, round conflicts, unequal totals, and exceeded caps', () => {
    const pool = makePool(5, [1700, 1500, 1500, 1500, 1300])
    const unrestricted: MixerSettings = {
      courtCount: 1,
      matchCount: 2,
      maxPartnerMeetings: null,
      maxOpponentMeetings: null,
      maxMatchProbability: null,
      maxRatingDifference: null,
    }
    expect(() => validateMixerPlan(makePlan({ version: 2, settings: unrestricted }), pool)).toThrow('MIXER_INVALID')
    expect(() => validateMixerPlan(makePlan({
      settings: unrestricted,
      games: [
        { id: 2, round: 1, homePoolPlayerIds: ['p1', 'p2'], awayPoolPlayerIds: ['p3', 'p4'] },
        { id: 1, round: 2, homePoolPlayerIds: ['p1', 'p3'], awayPoolPlayerIds: ['p2', 'p5'] },
      ],
    }), pool)).toThrow('MIXER_INVALID')

    // Round conflict
    expect(() => mixerMetrics(makePlan({
      settings: unrestricted,
      games: [
        { id: 1, round: 1, homePoolPlayerIds: ['p1', 'p2'], awayPoolPlayerIds: ['p3', 'p4'] },
        { id: 2, round: 1, homePoolPlayerIds: ['p1', 'p3'], awayPoolPlayerIds: ['p2', 'p5'] },
      ],
    }), pool)).toThrow('MIXER_CONFLICT')

    // Unequal game counts (p5 plays 0, p1..p4 play 2)
    expect(() => validateMixerPlan(makePlan({
      settings: unrestricted,
      games: [
        { id: 1, round: 1, homePoolPlayerIds: ['p1', 'p2'], awayPoolPlayerIds: ['p3', 'p4'] },
        { id: 2, round: 2, homePoolPlayerIds: ['p1', 'p3'], awayPoolPlayerIds: ['p2', 'p4'] },
      ],
    }), pool)).toThrow('MIXER_INVALID')

    // Exceeds rating spread cap (1700 - 1300 = 400 > 200)
    expect(() => validateMixerPlan(makePlan({
      settings: { ...unrestricted, maxRatingDifference: 200 },
    }), pool)).toThrow('MIXER_INVALID')

    // Exceeds favorite probability cap
    expect(() => validateMixerPlan(makePlan({
      settings: { ...unrestricted, maxMatchProbability: 0.51 },
    }), pool)).toThrow('MIXER_INVALID')

    // Exceeds opponent meeting cap (p1 vs p3/p4, p2 vs p3 = 2 > 1)
    expect(() => validateMixerPlan(makePlan({
      settings: { ...unrestricted, maxOpponentMeetings: 1 },
    }), pool)).toThrow('MIXER_INVALID')
  })
})
