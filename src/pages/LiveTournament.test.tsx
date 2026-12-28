import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { LiveTournamentPage } from './LiveTournament'

vi.mock('../lib/confirmation', () => ({
  useConfirm: () => vi.fn(),
}))

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ isAdmin: false }),
}))

vi.mock('../context/LeagueContext', () => ({
  useLeague: () => ({
    league: { id: 'l1', slug: 'sdsap', name: 'SDSAP League', status: 'active' },
    leaguePath: (path: string) => path,
  }),
}))

vi.mock('../context/SeasonContext', () => ({
  useSeason: () => ({
    selectedSeason: {
      id: 's1',
      name: 'Tournament 3',
      status: 'active',
      format: 'mixer',
      live_court_count: 2,
    },
    isSelectedSeasonActive: true,
    isLoading: false,
  }),
}))

vi.mock('../hooks/useTournamentRealtime', () => ({
  useTournamentRealtime: () => ({ status: 'connected', lastSyncedAt: null }),
}))

vi.mock('../hooks/useMatches', () => ({
  useMatches: () => ({
    isLoading: false,
    error: null,
    data: [
      {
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
          name: 'Home',
          color: '#34D399',
          players: [
            { pool_player_id: 'p1', name: 'Pain', rating: 1800, is_present: false, duel_rank: null },
            { pool_player_id: 'p2', name: 'Hiep', rating: 1750, is_present: false, duel_rank: null },
          ],
        },
        away_team: {
          id: 't2',
          name: 'Away',
          color: '#38BDF8',
          players: [
            { pool_player_id: 'p3', name: 'Tuan Anh', rating: 1720, is_present: false, duel_rank: null },
            { pool_player_id: 'p4', name: 'Tung', rating: 1700, is_present: false, duel_rank: null },
          ],
        },
        winner: null,
      },
    ],
  }),
}))

vi.mock('../hooks/useStandings', () => ({
  useStandings: () => ({
    isLoading: false,
    error: null,
    standings: [],
    mixerStandings: [],
  }),
}))

vi.mock('../hooks/useTeams', () => ({
  useTeamsWithPlayers: () => ({
    isLoading: false,
    error: null,
    data: [
      {
        id: 't1',
        name: 'Squad A',
        color: '#34D399',
        players: [
          { id: 'tp1', pool_player_id: 'p1', name: 'Pain', rating: 1800, is_present: false, duel_rank: null },
          { id: 'tp2', pool_player_id: 'p2', name: 'Hiep', rating: 1750, is_present: true, duel_rank: null },
        ],
      },
    ],
  }),
}))

vi.mock('../components/LiveMatchCard', () => ({
  LiveMatchCard: () => <div data-testid="live-match-card" />,
}))

vi.mock('../components/MixerStandings', () => ({
  MixerStandings: () => <div data-testid="mixer-standings" />,
}))

vi.mock('../components/LeagueTeamDuelScoreboard', () => ({
  LeagueTeamDuelScoreboard: () => null,
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      key === 'live.attendanceCount'
        ? `${params?.present} of ${params?.total} players present`
        : key,
    i18n: { language: 'en' },
  }),
}))

describe('LiveTournamentPage player attendance arrow', () => {
  it('renders a stroked SVG chevron inside a subtle toggle circle instead of the flat unicode glyph', () => {
    const queryClient = new QueryClient()
    const html = renderToStaticMarkup(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <LiveTournamentPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    const attendanceCard = html.match(/<details id="live-attendance"[\s\S]*?<\/details>/)?.[0] ?? ''
    expect(attendanceCard).toContain('live.playerAttendance')
    expect(attendanceCard).toContain('1 of 2 players present')
    expect(attendanceCard).toContain('<svg')
    expect(attendanceCard).toContain('m6 9 6 6 6-6')
    expect(attendanceCard).toContain('group-open:rotate-180')
    expect(attendanceCard).not.toContain('⌄')
  })
})
