import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { LiveMatchCard } from './LiveMatchCard'
import type { MatchWithTeams, PlayerRankingRow } from '../types'
import type { RankingHonors } from '../lib/rankingHonors'

const mockMeta = {
  rankingsById: new Map<string, PlayerRankingRow>(),
  honors: {
    top1: null,
    top2: null,
    top3: null,
    streak: null,
    byPlayerId: {},
  } as RankingHonors,
}

vi.mock('../hooks/useMatchPlayerMeta', async () => {
  const actual = await vi.importActual<typeof import('../hooks/useMatchPlayerMeta')>(
    '../hooks/useMatchPlayerMeta',
  )
  return {
    ...actual,
    useMatchPlayerMeta: () => mockMeta,
  }
})
vi.mock('../context/LeagueContext', () => ({
  useLeague: () => ({
    league: { id: 'l1', slug: 'sdsap', name: 'SDSAP League', status: 'active' },
    leaguePath: (path: string) => path,
  }),
}))
vi.mock('../context/SeasonContext', () => ({
  useSeason: () => ({
    selectedSeason: { id: 's1', name: 'Season 1', status: 'active', format: 'mixer' },
    isSelectedSeasonActive: true,
  }),
}))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      key === 'mixer.round' ? `Round ${params?.round} · Match ${params?.game}` : key,
    i18n: { language: 'en' },
  }),
}))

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
  mixer_sequence_number: 1,
  home_pool_player_ids: ['p1', 'p2'],
  away_pool_player_ids: ['p3', 'p4'],
  created_at: '2026-12-01T00:00:00Z',
  home_team: {
    id: 't1',
    name: 'Home Pair',
    color: '#34D399',
    players: [
      { pool_player_id: 'p1', name: 'Pain', rating: 1800, is_present: true, duel_rank: null },
      { pool_player_id: 'p2', name: 'Kizaru', rating: 1750, is_present: false, duel_rank: null },
    ],
  },
  away_team: {
    id: 't2',
    name: 'Away Pair',
    color: '#38BDF8',
    players: [
      { pool_player_id: 'p3', name: 'Tung', rating: 1720, is_present: false, duel_rank: null },
      { pool_player_id: 'p4', name: 'Trung', rating: 1700, is_present: false, duel_rank: null },
    ],
  },
  winner: null,
}

describe('LiveMatchCard', () => {
  it('renders waiting cards with distinct dashed styling, clock icon, no waiting-for text, and player presence dots', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <LiveMatchCard match={baseMatch} tone="waiting" />
      </MemoryRouter>,
    )

    expect(html).toContain('data-live-tone="waiting"')
    expect(html).toContain('border-dashed')
    expect(html).toContain('Round 1 · Match 1')
    expect(html).not.toContain('· Round 1 · Match 1')
    expect(html).not.toContain('Waiting for')
    expect(html).toContain('<svg')
    expect(html).toContain('data-player-presence="present"')
    expect(html).toContain('data-player-presence="absent"')
    expect(html).toContain('opacity-50')
  })

  it('renders available cards with solid ready styling and no presence dots', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <LiveMatchCard match={baseMatch} label="Ready" tone="available" />
      </MemoryRouter>,
    )

    expect(html).toContain('data-live-tone="available"')
    expect(html).not.toContain('border-dashed')
    expect(html).toContain('Ready')
    expect(html).toContain(' · Round 1 · Match 1')
    expect(html).not.toContain('data-player-presence=')
  })
})
