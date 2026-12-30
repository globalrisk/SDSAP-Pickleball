import { expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { PlayerRankingsTable } from './PlayerRankingsTable'
import { RankingPodium } from './RankingPodium'
import type { PlayerRankingRow } from '../types'

vi.mock('../context/LeagueContext', () => ({
  useLeague: () => ({ leaguePath: (path: string) => path }),
}))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

const sampleRows: PlayerRankingRow[] = [
  {
    id: 'p1',
    rank: 1,
    name: 'Hoang Nam',
    status: 'active',
    rating: 1720,
    ratingDeviation: 55,
    conservativeRating: 1555,
    matchesPlayed: 12,
    provisional: false,
    volatility: 0.06,
    title: null,
  },
  {
    id: 'p2',
    rank: 2,
    name: 'Khanh Vy',
    status: 'active',
    rating: 1640,
    ratingDeviation: 60,
    conservativeRating: 1460,
    matchesPlayed: 9,
    provisional: false,
    volatility: 0.06,
    title: null,
  },
  {
    id: 'p3',
    rank: 3,
    name: 'Duc Anh',
    status: 'active',
    rating: 1580,
    ratingDeviation: 65,
    conservativeRating: 1385,
    matchesPlayed: 8,
    provisional: false,
    volatility: 0.06,
    title: null,
  },
  {
    id: 'p4',
    rank: 4,
    name: 'Minh Tuan',
    status: 'active',
    rating: 1510,
    ratingDeviation: 70,
    conservativeRating: 1300,
    matchesPlayed: 6,
    provisional: false,
    volatility: 0.06,
    title: null,
  },
]

it('renders tiered Top 1/2/3 rows and overlapping Win Streak for standard and newly created leagues', () => {
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <PlayerRankingsTable
        rows={sampleRows}
        honors={{
          top1: { playerId: 'p1', count: 1, stage: 1 },
          top2: { playerId: 'p2' },
          top3: { playerId: 'p3' },
          streak: { playerId: 'p2', count: 7, stage: 5 },
          byPlayerId: {
            p1: { podium: { kind: 'top1', count: 1, stage: 1 }, streak: null },
            p2: { podium: { kind: 'top2' }, streak: { count: 7, stage: 5 } },
            p3: { podium: { kind: 'top3' }, streak: null },
          },
        }}
      />
    </MemoryRouter>,
  )

  expect(html).toContain('data-podium-honor="top1"')
  expect(html).toContain('data-podium-honor="top2"')
  expect(html).toContain('data-podium-honor="top3"')
  expect(html).toContain('data-streak-honor="5"')
  expect(html).toContain('matchHonors.top1.title')
  expect(html).toContain('matchHonors.top1.detail')
  expect(html).toContain('matchHonors.top2.title')
  expect(html).toContain('matchHonors.top2.detail')
  expect(html).toContain('matchHonors.top3.title')
  expect(html).toContain('matchHonors.top3.detail')
  expect(html).toContain('matchHonors.streak.title V')
  expect(html).toContain('matchHonors.streak.detail')
  expect(html).toContain('Minh Tuan')
})

it('renders player profile pictures on both honor and standard rows when set', () => {
  const withAvatars = sampleRows.map((row) =>
    row.id === 'p1'
      ? { ...row, avatarUrl: 'https://example.supabase.co/storage/v1/object/public/player-avatars/p1/avatar?v=1' }
      : row.id === 'p4'
        ? { ...row, avatarUrl: 'https://example.supabase.co/storage/v1/object/public/player-avatars/p4/avatar?v=2' }
        : row,
  )
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <PlayerRankingsTable
        rows={withAvatars}
        honors={{
          top1: { playerId: 'p1', count: 1, stage: 1 },
          top2: null,
          top3: null,
          streak: null,
          byPlayerId: { p1: { podium: { kind: 'top1', count: 1, stage: 1 }, streak: null } },
        }}
      />
    </MemoryRouter>,
  )
  expect(html).toContain('player-avatars/p1/avatar?v=1')
  expect(html).toContain('player-avatars/p4/avatar?v=2')
})

it('does not expose a raw score or rated matches count when a Ranked podium row has no rank state', () => {
  const row = sampleRows[0]!
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <RankingPodium rows={[row]} mode="ranked" playerPath={(id) => `/players/${id}`} />
    </MemoryRouter>,
  )

  expect(html).toContain(row.name)
  expect(html).not.toContain('rankings.ratedMatches')
  expect(html).not.toContain(`>${row.rating}<`)
})
