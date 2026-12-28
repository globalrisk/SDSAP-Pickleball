import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { buildRatingsReplacement } from './ratingRepository'
import { ladder } from './ranked'

const match = {
  id: 'match', status: 'completed', season_id: 'season', result_recorded_at: '2026-09-01T12:00:00Z',
  winner_team_id: 'home', home_team_id: 'home', away_team_id: 'away', home_score: 11, away_score: 7,
  home_pool_player_ids: ['a', 'b'], away_pool_player_ids: ['c', 'd'],
  home_team: { players: [] }, away_team: { players: [] }, seasons: { league_id: 'league', starts_at: '2026-09-01T00:00:00Z' },
}

function fakeDb(onRead: (table: string) => void = () => {}, matches = [match]) {
  let revision = 4
  const pool = ['a', 'b', 'c', 'd'].map((pool_player_id) => ({ pool_player_id, initial_rating: 1500 }))
  const reads: string[] = []
  const db = {
    from(table: string) {
      let from = 0
      let to = 499
      const query = {
        select() { return query }, eq() { return query }, order() { return query },
        range(start: number, end: number) { from = start; to = end; return query },
        single() { return query },
        then(resolve: (value: unknown) => unknown) {
          reads.push(table)
          const rows = table === 'league_players' ? pool : table === 'matches' ? matches : pool
          const data = ['rating_state', 'global_rating_state'].includes(table) ? { revision } : rows.slice(from, to + 1)
          onRead(table)
          if (table === 'matches') revision += 1 // Another admin commits after this match snapshot.
          return Promise.resolve(resolve({ data, error: null }))
        },
      }
      return query
    },
  } as unknown as SupabaseClient
  return { db, reads, currentRevision: () => revision }
}

describe('rating replay snapshot', () => {
  it('keeps placed RP and standings stable when a different league corrects an earlier result', async () => {
    const games = Array.from({ length: 6 }, (_, i) => ({ ...match, id: 'local-' + i,
      result_recorded_at: new Date(Date.UTC(2026, 10, 10 + i)).toISOString() }))
    const outside = { ...match, seasons: { ...match.seasons, league_id: 'other' } }
    const scores = async (winner_team_id: string) => {
      const { db } = fakeDb(undefined, [...games, { ...outside, winner_team_id }])
      const replay = await buildRatingsReplacement(db, 'league')
      const players = replay.playerRatings.map(p => ({ ...p, name: p.id, status: 'active' as const,
        initial_rating: 1500, created_at: '' }))
      const standings = ladder(players, replay.historyRows.filter(row => row.match_id != null)
        .map(row => ({ ...row, match_id: row.match_id! })),
        games.map(g => ({ id: g.id, event: g.id, quarter: 1, finished: true, winners: ['a', 'b'] })),
        1, [{ number: 1, started_at: '2026-11-01', ended_at: null, openings: {}, final_rows: null, scoring_version: 'climb' }])
      return { standings, global: replay.global.playerRatings }
    }
    const before = await scores('home')
    const corrected = await scores('away')
    expect(before.standings.every(row => row.ranked?.placementRp != null)).toBe(true)
    expect(corrected.standings).toEqual(before.standings)
    expect(corrected.global).not.toEqual(before.global)
  })

  it('keeps the earlier revision so an overlapping commit cannot pass the save check', async () => {
    const state = fakeDb()
    const replacement = await buildRatingsReplacement(state.db, 'league')
    expect(state.reads[0]).toBe('rating_state')
    expect(replacement.expectedRevision).toBe(4)
    expect(replacement.expectedRevision).not.toBe(state.currentRevision())
    expect(replacement.historyRows.filter((row) => row.match_id === 'match')).toHaveLength(4)
  })

  it('includes an unsaved result and excludes a reverted result before the atomic save', async () => {
    const state = fakeDb()
    const included = await buildRatingsReplacement(state.db, 'league', {
      matchId: 'match', mode: 'completed', winnerTeamId: 'away', homePoolPlayerIds: ['a', 'b'], awayPoolPlayerIds: ['c', 'd'],
    })
    expect(included.playerRatings.find((row) => row.id === 'c')!.rating).toBeGreaterThan(1500)
    const excluded = await buildRatingsReplacement(state.db, 'league', { matchId: 'match', mode: 'exclude' })
    expect(excluded.historyRows).toHaveLength(4)
    expect(excluded.playerRatings.every((row) => Math.abs(row.rating_deviation - 275) < 1e-8)).toBe(true)
  })
})
