import { describe, expect, it } from 'vitest'
import type { RatingHistoryPoint } from '../types'
import type { Ranked } from './ranked'
import { getRankedMatchResult, getRankedPlacementMatches } from './rankedMatchHistory'

const ranked: Ranked = {
  q: 2,
  rp: 1477,
  official: 1458,
  placements: ['W', 'W', 'L', 'W', 'W'],
  placementRp: 1450,
  wins: 5,
  movement: 0,
  delta: 19,
  openings: { 1: 1400, 2: 1450 },
  points: {
    loss: { q: 2, rp: 1458.2, delta: -11.6 },
    win: { q: 2, rp: 1477.1, delta: 18.9 },
    promotion: { q: 2, rp: 1454, delta: 14 },
    archived: { q: 1, rp: 1441, delta: 4 },
    unchanged: { q: 2, rp: 1477, delta: 0 },
    corrupt: { q: 2, rp: 1400, delta: Number.NaN },
  },
}

describe('ranked match history', () => {
  it('shows signed changes from the rounded pre-match and post-match scores', () => {
    expect(getRankedMatchResult(ranked, 'win')).toMatchObject({
      change: 19,
      rankAfter: 'Platinum III',
      progress: { earned: 27, span: 50, remaining: 23 },
    })
    expect(getRankedMatchResult(ranked, 'loss')).toMatchObject({ change: -12, promoted: false })
    expect(getRankedMatchResult(ranked, 'unchanged')).toMatchObject({ change: 0 })
  })

  it('labels a tier crossing as a promotion only after placements', () => {
    const expected = { rankAfter: 'Bạch Kim III' }
    expect(getRankedMatchResult(ranked, 'promotion', 'vi')).toMatchObject({ ...expected, promoted: true })
    expect(getRankedMatchResult(ranked, 'promotion', 'vi', true)).toMatchObject({ ...expected, promoted: false })
  })

  it('withholds current placement RP before rank reveal and keeps archived results readable', () => {
    const unplaced: Ranked = { ...ranked, placementRp: undefined, placements: ['W'] }
    expect(getRankedMatchResult(unplaced, 'win')).toBeNull()
    expect(getRankedMatchResult(unplaced, 'archived')).toMatchObject({ change: 4 })
    expect(getRankedMatchResult(ranked, 'missing')).toBeNull()
    expect(getRankedMatchResult(ranked, 'corrupt')).toBeNull()
  })

  it('identifies the first five scored matches per ranked season in replay order', () => {
    const point = (sequence: number, rankedQuarter: number, matchId: string | null, legacy = false): RatingHistoryPoint => ({
      id: `entry-${sequence}`, sequence, rankedQuarter, matchId, legacy,
      rating: 1400, ratingDeviation: 0, recordedAt: '', result: 'W',
      roundNumber: null, seasonId: null, seasonName: null, seasonStartsAt: null, resultRecordedAt: null,
      partnerName: null, opponentNames: [], scoreLabel: null,
    })
    const seasonOne = Array.from({ length: 6 }, (_, index) => point(index + 2, 1, `game-${index + 1}`))
    const history = [point(8, 2, 'new-season'), ...seasonOne.reverse(), point(1, 1, 'legacy', true), point(0, 1, null)]
    expect(getRankedPlacementMatches(history)).toEqual(new Set(['game-1', 'game-2', 'game-3', 'game-4', 'game-5', 'new-season']))
  })
})
