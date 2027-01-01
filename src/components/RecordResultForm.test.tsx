import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ConfirmationContext } from '../lib/confirmation'
import { UndoResultProvider } from '../context/UndoResultContext'
import type { MatchWithTeams } from '../types'
import { RecordResultForm } from './RecordResultForm'

vi.mock('../context/LeagueContext', () => ({
  useLeague: () => ({
    league: { id: 'l1', slug: 'sdsap', name: 'SDSAP League', status: 'active' },
    leaguePath: (path: string) => path,
  }),
}))

vi.mock('../context/SeasonContext', () => ({
  useSeason: () => ({
    selectedSeason: { id: 's1', name: 'Free Style 1', status: 'active', format: 'mixer' },
    isSelectedSeasonActive: true,
  }),
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en' },
  }),
}))

const mixerMatch: MatchWithTeams = {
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
    name: 'Nguyễn Hoàng Trường Giang + Trần Minh Phương Anh',
    color: '#34D399',
    players: [
      { pool_player_id: 'p1', name: 'Nguyễn Hoàng Trường Giang', rating: 1800, is_present: true, duel_rank: null },
      { pool_player_id: 'p2', name: 'Trần Minh Phương Anh', rating: 1750, is_present: true, duel_rank: null },
    ],
  },
  away_team: {
    id: 't2',
    name: 'An + Bo',
    color: '#38BDF8',
    players: [
      { pool_player_id: 'p3', name: 'An', rating: 1720, is_present: true, duel_rank: null },
      { pool_player_id: 'p4', name: 'Bo', rating: 1700, is_present: true, duel_rank: null },
    ],
  },
  winner: null,
}

function renderForm(awayFirst = false) {
  return renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ConfirmationContext.Provider value={async () => false}>
          <UndoResultProvider>
            <RecordResultForm match={mixerMatch} awayFirst={awayFirst} />
          </UndoResultProvider>
        </ConfirmationContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('RecordResultForm', () => {
  it('bottom-aligns both score inputs so uneven freestyle team names keep inputs level', () => {
    const html = renderForm()
    const labels = html.match(/<label\b[^>]*>/g) ?? []
    expect(labels).toHaveLength(2)
    for (const label of labels) {
      expect(label).toContain('flex')
      expect(label).toContain('flex-col')
      expect(label).toContain('justify-end')
      expect(label).toContain('min-w-0')
    }
    expect(html).toContain(mixerMatch.home_team.name)
    expect(html).toContain(mixerMatch.away_team.name)
  })

  it('preserves bottom alignment when awayFirst swaps the displayed order', () => {
    const html = renderForm(true)
    expect(html.indexOf(mixerMatch.away_team.name)).toBeLessThan(html.indexOf(mixerMatch.home_team.name))
    const labels = html.match(/<label\b[^>]*>/g) ?? []
    expect(labels).toHaveLength(2)
    expect(labels.every(label => label.includes('flex-col') && label.includes('justify-end'))).toBe(true)
  })
})
