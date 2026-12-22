import { expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { PicklePointsRankings } from './PicklePointsRankings'

const mockState = {
  leaderboard: [
    { id: 'p1', name: 'Kizaru', status: 'active' as const, balance: '120000.000000', rank: 1 },
    { id: 'p2', name: 'Duc Anh', status: 'active' as const, balance: '80000.000000', rank: 2 },
  ],
  bettingHonor: {
    playerId: 'p1',
    consecutiveCount: 3,
    latestNetProfit: '60000.000000',
    latestSeasonId: 's21',
    latestSeasonName: 'Season 21',
  } as {
    playerId: string
    consecutiveCount: number
    latestNetProfit: string
    latestSeasonId: string
    latestSeasonName: string
  } | null,
}

vi.mock('../hooks/usePicklePoints', () => ({
  usePickleLeaderboard: () => ({ data: mockState.leaderboard, isLoading: false, error: null }),
  useBettingHonor: () => ({ data: mockState.bettingHonor, isLoading: false, error: null }),
}))
vi.mock('../hooks/usePlayerPool', () => ({
  usePlayerPool: () => ({ data: [{ id: 'p1', avatar_url: null }, { id: 'p2', avatar_url: null }] }),
}))
vi.mock('../context/LeagueContext', () => ({
  useLeague: () => ({ league: { id: 'l1', slug: 'sdsap', name: 'SDSAP League', status: 'active' } }),
}))
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ isAdmin: false, user: null }),
}))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params?.count != null
        ? `${key}:${params.count}`
        : params?.profit != null
          ? `${key}:${params.profit}:${params.season}`
          : key,
  }),
}))

it('highlights the Betting King with the progressive jade-gold honor row on Pickle Points rankings', () => {
  const html = renderToStaticMarkup(<PicklePointsRankings />)

  expect(html).toContain('data-betting-honor="3"')
  expect(html).toContain('data-honor-kind="betting"')
  expect(html).toContain('matchHonors.betting.title III')
  expect(html).toContain('matchHonors.betting.detail')
  expect(html).toContain('honor-crest-jade')
  expect(html).toContain('pickle.betKingProfit:60.000 🥒:Season 21')
  expect(html).toContain('Duc Anh')
})

it('renders plain obsidian rows when no betting honor exists', () => {
  mockState.bettingHonor = null
  const html = renderToStaticMarkup(<PicklePointsRankings />)

  expect(html).not.toContain('data-betting-honor=')
  expect(html).not.toContain('honor-crest-jade')
  expect(html).not.toContain('picklePayout.history.title')
  expect(html).toContain('Kizaru')
  expect(html).toContain('Duc Anh')
})
