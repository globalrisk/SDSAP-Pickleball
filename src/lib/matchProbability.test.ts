import { describe, expect, it } from 'vitest'
import { calculateMatchProbability, resolveMatchProbability } from './matchProbability'
import { orientedMatch } from './matchFeed'
import type { MatchWithTeams } from '../types'

const baseMatch: MatchWithTeams = {
  id: 'm1',
  season_id: 's1',
  round_number: 1,
  home_team_id: 't1',
  away_team_id: 't2',
  status: 'scheduled',
  live_status: 'available',
  live_court_number: null,
  home_score: null,
  away_score: null,
  winner_team_id: null,
  result_recorded_at: null,
  duel_sequence_number: null,
  home_pool_player_ids: ['p1', 'p2'],
  away_pool_player_ids: ['p3', 'p4'],
  created_at: '2026-12-01T00:00:00Z',
  home_team: {
    id: 't1',
    name: 'Home',
    color: '#2563eb',
    players: [
      { pool_player_id: 'p1', name: 'P1', rating: 1900, is_present: true, duel_rank: null },
      { pool_player_id: 'p2', name: 'P2', rating: 1900, is_present: true, duel_rank: null },
    ],
  },
  away_team: {
    id: 't2',
    name: 'Away',
    color: '#ea580c',
    players: [
      { pool_player_id: 'p3', name: 'P3', rating: 1300, is_present: true, duel_rank: null },
      { pool_player_id: 'p4', name: 'P4', rating: 1300, is_present: true, duel_rank: null },
    ],
  },
  winner: null,
}

describe('resolveMatchProbability', () => {
  it('prefers precomputed global home_win_probability over local ratings', () => {
    const result = resolveMatchProbability({ ...baseMatch, home_win_probability: 0.35 })
    expect(result).toEqual({ home: 0.35, away: 0.65 })
  })

  it('falls back to local calculateMatchProbability when home_win_probability is missing', () => {
    const fallback = calculateMatchProbability(baseMatch.home_team, baseMatch.away_team)!
    expect(resolveMatchProbability(baseMatch)).toEqual({
      home: fallback.home,
      away: fallback.away,
    })
  })
})

describe('orientedMatch with home_win_probability', () => {
  it('flips home_win_probability when the focused player is on the away side', () => {
    const match = { ...baseMatch, home_win_probability: 0.25 }
    expect(orientedMatch(match, 'p3').home_win_probability).toBeCloseTo(0.75, 12)
    expect(orientedMatch(match, 'p1').home_win_probability).toBeCloseTo(0.25, 12)
  })
})
