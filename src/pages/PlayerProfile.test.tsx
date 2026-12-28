import { createInstance } from 'i18next'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import en from '../i18n/locales/en.json'
import { rankedLeague, type Ranked } from '../lib/ranked'
import type { PlayerProfile, RatingHistoryPoint } from '../types'
import { PlayerProfilePage } from './PlayerProfile'

const state = vi.hoisted(() => ({ leagueId: '', profile: null as PlayerProfile | null }))

vi.mock('../context/LeagueContext', () => ({ useLeague: () => ({
  league: { id: state.leagueId, equal_ranked_start: state.leagueId === 'new-league' },
  leaguePath: (path: string) => `/leagues/current${path}`,
}) }))
vi.mock('../context/SeasonContext', () => ({ useSeason: () => ({ activeSeason: null }) }))
vi.mock('../hooks/useTournamentRealtime', () => ({ useTournamentRealtime: () => {} }))
vi.mock('../hooks/usePlayerProfile', () => ({ usePlayerProfile: () => ({ data: state.profile }) }))
vi.mock('../components/PlayerProfileHero', () => ({ PlayerProfileHero: () => null }))
vi.mock('../components/PlayerBadgeEditor', () => ({ PlayerBadgeEditor: () => null }))

const i18n = createInstance()
await i18n.init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } })

const loss: RatingHistoryPoint = {
  id: 'point-1', matchId: 'loss', rating: 1480, ratingDeviation: 235, sequence: 1,
  recordedAt: '2026-11-02T12:00:00Z', resultRecordedAt: '2026-11-02T12:00:00Z',
  seasonId: 'season-1', seasonName: 'November Open', seasonStartsAt: '2026-11-01', roundNumber: 2,
  result: 'L', partnerName: 'An Nguyen', opponentNames: ['Minh Le', 'Bao Tran'],
  scoreLabel: '11-8', matchScore: { player: 8, opponents: 11 }, rankedQuarter: 1,
}
const win: RatingHistoryPoint = {
  ...loss, id: 'point-2', matchId: 'win', rating: 1512, sequence: 2,
  recordedAt: '2026-12-05T12:00:00Z', resultRecordedAt: '2026-12-05T12:00:00Z',
  seasonId: 'season-2', seasonName: 'December Open', seasonStartsAt: '2026-12-01', roundNumber: 3,
  result: 'W', scoreLabel: '7-11', matchScore: { player: 11, opponents: 7 },
}
const ranked: Ranked = {
  q: 1, rp: 1477, official: 1477, placements: ['L', 'W', 'W', 'L', 'W'], placementRp: 1440,
  wins: 4, movement: 0, delta: 19, openings: { 1: 1455 },
  points: { loss: { q: 1, rp: 1458, delta: -12 }, win: { q: 1, rp: 1477, delta: 19 } },
}

function renderHistory(leagueId: string, progress?: Ranked) {
  state.leagueId = leagueId
  state.profile = {
    id: 'player', name: 'Mai Pham', rating: 1512, initialRating: 1500, ratingDeviation: 235,
    rank: null, provisional: true, played: 2, wins: 1, losses: 1, winRate: 0.5, form: ['L', 'W'],
    ratingDelta: 12, history: [loss, win], ranked: progress, title: null,
    funStats: { currentStreak: null, bestPartner: null, toughestOpponent: null, biggestSwing: null },
    rivalries: { nemesis: null, favoriteOpponent: null, byOpponent: [] },
  }

  const html = renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={['/leagues/current/players/player']}>
        <Routes>
          <Route path="/leagues/current/players/:playerId" element={<PlayerProfilePage />} />
        </Routes>
      </MemoryRouter>
    </I18nextProvider>,
  )
  return html.split(en.profile.matchesTitle)[1] ?? ''
}

describe('Public profile match history', () => {
  it.each([rankedLeague, 'new-league'])('shows scores, lineups and ranked changes in %s', leagueId => {
    const history = renderHistory(leagueId, ranked)
    expect(history).toContain('<details')
    expect(history).toContain('December Open · Round 3')
    expect(history.indexOf('December Open')).toBeLessThan(history.indexOf('November Open'))
    expect(history).toContain(en.me.rankedHistory.victory)
    expect(history).toContain(en.me.rankedHistory.defeat)
    expect(history).toMatch(/>11 <span[^>]*>–<\/span> 7</)
    expect(history).toContain('Mai Pham &amp; An Nguyen')
    expect(history).toContain('Minh Le &amp; Bao Tran')
    expect(history).toContain('+19 RP')
    expect(history).toMatch(/[−-]12 RP/)
    expect(history).not.toMatch(/1477 RP|1458 RP|You &amp;/)
  })

  it.each([rankedLeague, 'new-league'])('hides placement RP and still shows scores in %s', leagueId => {
    const history = renderHistory(leagueId, { ...ranked, placementRp: undefined, placements: ['L', 'W'] })
    expect(history).toContain(en.me.rankedHistory.rpUnavailable)
    expect(history).toContain('Mai Pham &amp; An Nguyen')
    expect(history).not.toMatch(/[+−-](19|12) RP/)
  })

  it('keeps ratings hidden before a new league opens its first ranked season', () => {
    expect(renderHistory('new-league')).not.toMatch(/1512|\+32/)
  })

  it('keeps the rating change and post-match rating for standard leagues', () => {
    const history = renderHistory('standard-league')
    expect(history).toContain('+32')
    expect(history).toContain('1512')
  })
})
