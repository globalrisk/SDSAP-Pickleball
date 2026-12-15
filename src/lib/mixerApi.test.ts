import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Match, PoolPlayer, Season } from '../types'
import { MIXER_PLAN_VERSION, type MixerSettings } from './mixer'

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  rpc: vi.fn(),
  fetchContext: vi.fn(),
  fetch: vi.fn(),
}))

vi.mock('./supabase', () => ({
  supabase: {
    auth: { getSession: mocks.getSession },
    rpc: mocks.rpc,
  },
}))
vi.mock('./leagueTeamDuelApi', () => ({
  fetchFlexibleDuelContext: mocks.fetchContext,
}))

import { generateMixer, mixerBetCount, replaceMixerPlayer, saveMixer } from './mixerApi'

const pool: PoolPlayer[] = Array.from({ length: 5 }, (_, index) => ({
  id: `p${index + 1}`,
  name: `Player ${index + 1}`,
  status: 'active',
  rating: 1500,
  rating_deviation: 90,
  volatility: 0.06,
  initial_rating: 1500,
  created_at: '2026-12-01T00:00:00Z',
}))

const rosterIds = pool.map(p => p.id)

const season: Season = {
  id: 'season-1',
  league_id: 'league-1',
  name: 'Free Style Night',
  status: 'active',
  format: 'mixer',
  starts_at: '2026-12-01T00:00:00Z',
  ends_at: null,
  created_at: '2026-12-01T00:00:00Z',
  live_court_count: 1,
  mixer_plan_hash: null,
}

const settings: MixerSettings = {
  courtCount: 1,
  matchCount: 2,
  maxPartnerMeetings: 1,
  maxOpponentMeetings: 2,
  maxMatchProbability: 0.5,
  maxRatingDifference: 0,
}

const validGames = [
  { id: 1, round: 1, homePoolPlayerIds: ['p1', 'p2'], awayPoolPlayerIds: ['p3', 'p4'] },
  { id: 2, round: 2, homePoolPlayerIds: ['p1', 'p3'], awayPoolPlayerIds: ['p2', 'p5'] },
]

describe('mixerApi', () => {
  beforeEach(() => {
    mocks.getSession.mockReset()
    mocks.rpc.mockReset()
    mocks.fetchContext.mockReset()
    mocks.fetch.mockReset()
    vi.stubGlobal('fetch', mocks.fetch)
    mocks.getSession.mockResolvedValue({ data: { session: { access_token: 'tok' } }, error: null })
    mocks.fetchContext.mockResolvedValue({ rosterIds, pool, revision: 7, fingerprint: 'fp-1' })
  })

  it('generates and validates a versioned Free Style preview', async () => {
    mocks.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'OPTIMAL', games: validGames }),
    })
    const preview = await generateMixer(season, rosterIds, settings)
    expect(preview.status).toBe('OPTIMAL')
    if (!preview.plan) throw new Error('expected preview')
    expect(preview.plan.version).toBe(MIXER_PLAN_VERSION)
    expect(preview.plan.games.map(g => g.id)).toEqual([1, 2])
    expect(preview.revision).toBe(7)
    expect(preview.fingerprint).toBe('fp-1')
    expect(preview.metrics.rounds).toBe(2)
  })

  it('returns INFEASIBLE suggestions and UNKNOWN timeouts without throwing', async () => {
    mocks.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ status: 'INFEASIBLE', games: [], suggestions: { maxOpponentMeetings: 2 } }),
    })
    expect(await generateMixer(season, rosterIds, settings)).toEqual({
      status: 'INFEASIBLE',
      suggestions: { maxOpponentMeetings: 2 },
    })

    mocks.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ status: 'UNKNOWN', games: [] }),
    })
    expect(await generateMixer(season, rosterIds, settings)).toEqual({
      status: 'UNKNOWN',
      suggestions: undefined,
    })
  })

  it('rejects unauthenticated callers, stale rosters, HTTP failures, and invalid solver payloads', async () => {
    mocks.getSession.mockResolvedValueOnce({ data: { session: null }, error: null })
    await expect(generateMixer(season, rosterIds, settings)).rejects.toThrow('SOLVER_UNAUTHORIZED')

    await expect(generateMixer(season, rosterIds.slice(0, 4), settings)).rejects.toThrow('MIXER_STALE_DRAFT')

    mocks.fetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: 'SOLVER_BUSY' }),
    })
    await expect(generateMixer(season, rosterIds, settings)).rejects.toThrow('SOLVER_BUSY')

    mocks.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        status: 'FEASIBLE',
        games: [
          { id: 1, round: 1, homePoolPlayerIds: ['p1', 'p2'], awayPoolPlayerIds: ['p3', 'p4'] },
          { id: 2, round: 1, homePoolPlayerIds: ['p1', 'p3'], awayPoolPlayerIds: ['p2', 'p5'] },
        ],
      }),
    })
    await expect(generateMixer(season, rosterIds, settings)).rejects.toThrow('MIXER_CONFLICT')
  })

  it('forwards confirmation, bet count, and player replacement to the expected RPCs', async () => {
    mocks.rpc.mockResolvedValueOnce({ data: { hash: 'h', count: 2 }, error: null })
    mocks.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ status: 'OPTIMAL', games: validGames }),
    })
    const preview = await generateMixer(season, rosterIds, settings)
    if (!preview.plan) throw new Error('expected preview')
    await saveMixer(season.id, preview)
    expect(mocks.rpc).toHaveBeenCalledWith('save_and_generate_mixer_plan_atomic', {
      p_season_id: season.id,
      p_plan: preview.plan,
      p_expected_rating_revision: 7,
      p_expected_rating_fingerprint: 'fp-1',
      p_expected_plan_hash: null,
    })

    mocks.rpc.mockResolvedValueOnce({ data: 3, error: null })
    expect(await mixerBetCount('match-1')).toBe(3)
    expect(mocks.rpc).toHaveBeenCalledWith('mixer_match_bet_count', { p_match_id: 'match-1' })

    mocks.rpc.mockResolvedValueOnce({ data: null, error: null })
    const match = {
      id: 'match-1',
      home_pool_player_ids: ['p1', 'p2'],
      away_pool_player_ids: ['p3', 'p4'],
    } as Match
    await replaceMixerPlayer(match, 'p2', 'p5', 3, 4)
    expect(mocks.rpc).toHaveBeenCalledWith('replace_mixer_match_player', {
      p_match_id: 'match-1',
      p_outgoing_player_id: 'p2',
      p_incoming_player_id: 'p5',
      p_expected_home: ['p1', 'p2'],
      p_expected_away: ['p3', 'p4'],
      p_expected_bet_count: 3,
      p_expected_lineup_revision: 4,
    })
  })
})
