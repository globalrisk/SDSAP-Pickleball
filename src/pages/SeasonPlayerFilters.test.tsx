// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MatchWithTeams, PoolPlayer } from '../types'
import en from '../i18n/locales/en.json'
import { seasonMatchPlayers } from '../lib/playerMatches'
import { matchFeed, orientedMatch, progress } from '../lib/matchFeed'
import { rankedLeague } from '../lib/ranked'

import { useRankingHonors } from '../hooks/useRankingHonors'
import { EMPTY_RANKING_HONORS } from '../lib/rankingHonors'

vi.mock('../hooks/useRankingHonors', () => ({ useRankingHonors: vi.fn() }))

const state = vi.hoisted(() => ({ leagueId: 'league', matches: [] as MatchWithTeams[], pool: [] as PoolPlayer[], seasonId: 's1', playerId: null as string | null }))
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: null, isAdmin: false }) }))
vi.mock('../context/LeagueContext', () => ({ useLeague: () => ({ league: { id: state.leagueId, status: 'active' }, leaguePath: (path: string) => path }) }))
vi.mock('../context/SeasonContext', () => ({ useSeason: () => ({ selectedSeason: { id: state.seasonId, name: 'Selected season', status: 'active', format: 'team_duel' }, seasons: [], isSelectedSeasonActive: true }) }))
vi.mock('../hooks/useMatches', () => ({ useMatches: () => ({ data: state.matches, isSuccess: true }) }))
vi.mock('../hooks/usePlayerPool', () => ({ usePlayerPool: () => ({ data: state.pool, isSuccess: true }) }))
vi.mock('../hooks/useTeams', () => ({ useTeams: () => ({ data: [] }), useTeamsWithPlayers: () => ({ data: [] }) }))
vi.mock('../hooks/usePlayerPreference', () => ({ usePlayerPreference: () => ({ playerId: 'b', remember: true, storageAvailable: true, selectPlayer: vi.fn(), setRemember: vi.fn() }) }))
vi.mock('../hooks/usePlayerProfile', () => ({ usePlayerProfile: () => ({ data: { history: [], rivalries: { byOpponent: [] } } }) }))
vi.mock('../hooks/useTournamentRealtime', () => ({ useTournamentRealtime: vi.fn() }))
vi.mock('../hooks/useBets', () => ({ useBetData: () => ({ account: { data: { playerId: state.playerId } }, wallet: {}, bets: { data: [] } }) }))
vi.mock('../lib/confirmation', () => ({ useConfirm: () => async () => false }))
vi.mock('../components/Select', () => ({ Select: ({ children, onValueChange, ...props }: ComponentProps<'select'> & { onValueChange: (value: string) => void }) => <select {...props} onChange={e => onValueChange(e.target.value)}>{children}</select> }))
vi.mock('../components/MatchCard', () => ({ MatchCard: ({ match }: { match: MatchWithTeams }) => <article data-match-id={match.id} /> }))
vi.mock('../components/LeagueTeamDuelScoreboard', () => ({ LeagueTeamDuelScoreboard: () => null }))
vi.mock('../components/ArchivedSeasonBanner', () => ({ ArchivedSeasonBanner: () => null }))
vi.mock('../components/Layout', () => ({ SetupBanner: () => null, PageHeader: () => null, ErrorState: ({ message }: { message: string }) => <p>{message}</p> }))
import { PersonalTournamentCard } from '../components/PersonalTournamentCard'
import { MatchesPage } from './Matches'

function fixture(id: string, overrides: Partial<MatchWithTeams> = {}): MatchWithTeams {
  return {
    id, season_id: 's1', home_team_id: 'home', away_team_id: 'away',
    status: 'scheduled', live_status: 'available', live_court_number: null,
    home_score: null, away_score: null, winner_team_id: null, round_number: 1,
    home_pool_player_ids: ['a', 'b'], away_pool_player_ids: ['c', 'd'],
    result_recorded_at: null, created_at: '', winner: null,
    home_team: { id: 'home', name: 'Home', color: '', players: ['a', 'b', 'reserve'].map(id => ({ name: id.toUpperCase(), pool_player_id: id, is_present: true })) },
    away_team: { id: 'away', name: 'Away', color: '', players: ['c', 'd'].map(id => ({ name: id.toUpperCase(), pool_player_id: id, is_present: true })) },
    ...overrides,
  }
}

function matchLabel(row: Element) {
  const copy = row.cloneNode(true) as Element
  copy.querySelectorAll('[aria-hidden="true"]').forEach(node => node.remove())
  return copy.textContent
}

function render(page: 'Home' | 'Matches', path = '/') {
  const i18n = createInstance()
  void i18n.init({ lng: 'en', initAsync: false, resources: { en: { translation: en } } })
  const client = new QueryClient()
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(<QueryClientProvider client={client}><I18nextProvider i18n={i18n}><MemoryRouter initialEntries={[path]}>{page === 'Home' ? <PersonalTournamentCard /> : <MatchesPage />}</MemoryRouter></I18nextProvider></QueryClientProvider>)
  client.clear()
  return container
}
function optionIds(container: HTMLDivElement) {
  return [...container.querySelectorAll<HTMLButtonElement>('button[data-player-id]')]
    .map(button => button.dataset.playerId).filter(Boolean)
}

beforeEach(() => {
  state.leagueId = 'league'; state.seasonId = 's1'; state.playerId = null
  state.pool = ['a', 'b', 'c', 'd', 'reserve', 'outsider', 'e', 'f'].map(id => ({ id, name: id.toUpperCase(), status: 'active', rating: 1500, rating_deviation: 90, initial_rating: 1500, volatility: 0, created_at: '' }))
  state.matches = [fixture('scheduled'), fixture('completed', { status: 'completed' }), fixture('other-season', { season_id: 's2', home_pool_player_ids: ['e', 'f'] })]
})

describe('season participant filters', () => {
  for (const page of ['Home', 'Matches'] as const) {
    it(`${page} lists only distinct fixture participants in the selected season`, () => {
      expect(optionIds(render(page))).toEqual(['a', 'b', 'c', 'd'])
      state.seasonId = 's2'
      expect(optionIds(render(page))).toEqual(['c', 'd', 'e', 'f'])
      state.matches = []
      expect(optionIds(render(page))).toEqual([])
    })
  }
  it('keeps status when switching avatars and resets both controls', async () => {
    state.playerId = 'd'
    state.matches = [
      fixture('scheduled'), fixture('done', { status: 'completed' }),
      fixture('other', { status: 'completed', away_pool_player_ids: ['e', 'f'] }),
    ]
    const i18n = createInstance()
    await i18n.init({ lng: 'en', resources: { en: { translation: en } } })
    const client = new QueryClient()
    const host = document.createElement('div')
    const root = createRoot(host)
    const click = async (button: HTMLButtonElement) => { await act(async () => button.click()) }
    const avatar = (id: string) => host.querySelector<HTMLButtonElement>(`button[data-player-id="${id}"]`)!
    const rows = () => [...host.querySelectorAll<HTMLElement>('[data-scroll-row]')].map(row => row.dataset.scrollRow)
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    try {
      await act(async () => root.render(
        <QueryClientProvider client={client}>
          <I18nextProvider i18n={i18n}><MemoryRouter><MatchesPage /></MemoryRouter></I18nextProvider>
        </QueryClientProvider>,
      ))
      expect(avatar('').getAttribute('aria-pressed')).toBe('true')
      expect(avatar('').nextElementSibling).toBe(avatar('d'))
      const statuses = host.querySelector('[aria-label="Match status"]')!
      expect(statuses.closest('details')).toBeNull()
      expect(host.textContent).not.toContain(en.feed.reset)
      await click([...statuses.querySelectorAll('button')].find(b => b.textContent === en.ux.results)!)
      await click(avatar('d'))
      expect(rows()).toEqual(['done'])
      await click(avatar('e'))
      expect(rows()).toEqual(['other'])
      await click(avatar(''))
      expect(rows().sort()).toEqual(['done', 'other'])
      await click(avatar('e'))
      await click([...host.querySelectorAll('button')].find(b => b.textContent === en.feed.reset)!)
      expect(rows()).toHaveLength(3)
      expect(avatar('').getAttribute('aria-pressed')).toBe('true')
    } finally {
      await act(async () => root.unmount())
      vi.unstubAllGlobals()
      client.clear()
    }
  })
  it('scopes results to the lookup without replacing the personal schedule', () => {
    state.playerId = 'a'
    state.matches = [
      fixture('mine'), fixture('win', { status:'completed' }),
      fixture('other', { status:'forfeit', home_pool_player_ids:['e','f'] }),
    ]
    const results = render('Matches','/matches?player=e&status=results')
    expect([...results.querySelectorAll('[data-match-id]')].map(el=>el.getAttribute('data-match-id'))).toEqual(['other'])
    expect(render('Home').querySelector('[data-home-match]')?.getAttribute('data-home-match')).toBe('mine')
    expect(render('Matches','/matches?scope=mine&status=results').querySelector('[data-match-id]')?.getAttribute('data-match-id')).toBe('win')
  })
  it('shows the complete schedule and history without opening Matches', () => {
    state.playerId = 'a'
    state.matches = Array.from({length:10},(_,index)=>fixture('game'+index, {
      round_number:index, status:index<5?'completed':'scheduled',
    }))
    const home = render('Home')
    expect(home.querySelectorAll('[data-home-match]')).toHaveLength(10)
    expect(home.querySelectorAll('button[aria-expanded=false]')).toHaveLength(10)
  })
  it('defaults to the first participant until the linked account plays in this season', () => {
    state.playerId = 'e'
    const home = render('Home')
    expect(home.querySelector('select')).toBeNull()
    expect(home.querySelector('[aria-pressed=true]')?.getAttribute('aria-label')).toBe('A')
    expect(home.querySelector('a[href="/me?tab=overview"]')).toBeTruthy()
    expect(home.textContent).not.toContain(en.personal.playerUnavailable)
    state.seasonId = 's2'
    expect(render('Home').querySelector('[aria-pressed=true]')?.getAttribute('aria-label')).toBe('E')
  })
  it('shows tournament-wide progress with a segment per match, excluding cancelled games', () => {
    state.matches = [fixture('a'), fixture('b', { status: 'completed' }), fixture('c', { status: 'cancelled' })]
    const bar = render('Home').querySelector('[role=progressbar]')!
    expect(bar.getAttribute('aria-valuenow')).toBe('50')
    expect(bar.getAttribute('aria-valuetext')).toBe('1/2 played')
    expect(bar.lastElementChild?.children).toHaveLength(2)
  })
  it('keeps archived participants even if now inactive and resolves snapshot names from the pool', () => {
    state.pool[0]!.status = 'inactive'; state.pool[0]!.name = 'Renamed player'
    state.matches = [fixture('historical', { home_team: { id: 'home', name: 'Home', color: '', players: [] } })]
    for (const page of ['Home', 'Matches'] as const) {
      const view = render(page)
      expect(optionIds(view)).toEqual(['b', 'c', 'd', 'a'])
      expect(view.querySelector('button[aria-label="Renamed player"]')?.textContent).toContain('Renamed player')
    }
  })
  it('retains fixed-pair legacy fixtures and never falls back to the whole league', () => {
    const legacy = fixture('legacy', { home_pool_player_ids: null, away_pool_player_ids: null })
    legacy.home_team.players = legacy.home_team.players!.slice(0, 2)
    expect(seasonMatchPlayers([legacy], 's1', state.pool).map(player => player.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(seasonMatchPlayers([legacy], undefined, state.pool)).toEqual([])
  })
  it('defaults to all games and keeps personal matches oriented when browsing Matches', () => {
    state.playerId = 'd'
    state.matches = [fixture('mine'),fixture('other',{away_pool_player_ids:['e','f']})]
    const view = render('Matches')
    expect(view.querySelectorAll('[data-scroll-row]')).toHaveLength(2)
    expect(matchLabel(view.querySelector('[data-scroll-row=mine] button')!)).toBe('DCvsAB')
    const expandedView = render('Matches','/matches?match=mine')
    expect(expandedView.querySelector('[data-scroll-row=mine]')?.getAttribute('data-expanded')).toBe('true')
    expect(expandedView.querySelector('[data-scroll-row=other]')?.hasAttribute('data-expanded')).toBe(false)
    expect(expandedView.querySelector('[data-scroll-row=mine] [role=region] article')).toBeTruthy()
  })
  it('keeps one completed list when switching players after finishing all seven matches', () => {
    state.leagueId = 'completed-feed'
    state.playerId = 'a'
    state.matches = Array.from({ length: 7 }, (_, i) => fixture('result-' + i, {
      status: 'completed', winner_team_id: 'home', home_score: 11, away_score: 7,
    }))
    const i18n = createInstance()
    void i18n.init({ lng: 'en', initAsync: false, resources: { en: { translation: en } } })
    const client = new QueryClient()
    const host = document.createElement('div')
    const root = createRoot(host)
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    try {
      flushSync(() => root.render(
        <QueryClientProvider client={client}>
          <I18nextProvider i18n={i18n}><MemoryRouter><PersonalTournamentCard /></MemoryRouter></I18nextProvider>
        </QueryClientProvider>,
      ))
      for (const name of ['D', 'A']) {
        const avatar = host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!
        flushSync(() => avatar.click())
        expect(avatar.getAttribute('aria-pressed')).toBe('true')
        const rows = [...host.querySelectorAll<HTMLElement>('[data-home-match]')]
        expect(rows.map(row => row.dataset.homeMatch)).toEqual(state.matches.map(m => m.id))
        expect(rows.every(row => matchLabel(row)?.startsWith(name))).toBe(true)
      }
    } finally {
      root.unmount()
      client.clear()
      scroll.mockRestore()
    }
  })
  it('shows both sides on fire even before a fixture is up next', () => {
    state.playerId = 'a'
    vi.mocked(useRankingHonors).mockReturnValueOnce({
      ...EMPTY_RANKING_HONORS,
      byPlayerId: {
        a: { podium: null, streak: { count: 6, stage: 3 } },
        c: { podium: null, streak: { count: 4, stage: 1 } },
      },
    })
    const home = render('Home')
    const match = home.querySelector('[data-home-match="scheduled"]')
    expect(match?.querySelector('[data-on-fire-stage="3"] canvas')).toBeTruthy()
    expect(match?.querySelector('[data-on-fire-stage="1"] canvas')).toBeTruthy()
    expect(match?.querySelectorAll('[data-fire-mode="subtle"]')).toHaveLength(2)
    const completed = home.querySelector('[data-home-match="completed"]')
    expect(completed?.querySelectorAll('[data-fire-mode="glow"]')).toHaveLength(2)
    expect(completed?.querySelector('canvas')).toBeNull()
  })
  it('renders the away player’s fire on the left before opening Matches details', () => {
    state.playerId = 'd'
    vi.mocked(useRankingHonors).mockReturnValueOnce({
      ...EMPTY_RANKING_HONORS,
      byPlayerId: { d: { podium: null, streak: { count: 6, stage: 3 } } },
    })
    const row = render('Matches').querySelector('[data-scroll-row="scheduled"] button')
    expect(row?.getAttribute('aria-expanded')).toBe('false')
    expect(row?.querySelector('[data-on-fire-stage="3"] canvas')).toBeTruthy()
    expect(row?.querySelector('.honor-edge-gleam')).toBeTruthy()
  })
  it('offers the full personal schedule before play without labelling a fixture Up next', () => {
    state.playerId = 'a'
    state.matches = [
      fixture('later', { round_number: 3 }),
      fixture('first', { round_number: 1 }),
      fixture('other-player', { home_pool_player_ids: ['e', 'f'] }),
      fixture('other-season', { season_id: 's2' }),
    ]
    const home = render('Home')
    expect(home.querySelector('[data-home-match]')?.getAttribute('data-home-match')).toBe('first')
    expect(home.querySelectorAll('[data-home-match]')).toHaveLength(2)
    expect(home.textContent).toContain('0/2 played')
    expect(home.querySelectorAll('[data-home-match]')[1].getAttribute('data-home-match')).toBe('later')
    expect(home.textContent).not.toContain(en.personal.upNext)
  })
  it('prioritizes a live court and keeps completed games below the schedule', () => {
    state.playerId = 'a'
    state.matches = [
      fixture('done', { status: 'completed', home_score: 11, away_score: 9, winner_team_id: 'home' }),
      fixture('later'),
      fixture('live', { live_status: 'playing', live_court_number: 2, round_number: 3 }),
    ]
    const home = render('Home')
    expect([...home.querySelectorAll('[data-home-match]')].map(card => card.getAttribute('data-home-match'))).toEqual(['live', 'later', 'done'])
    expect(home.querySelector('[data-home-match="live"]')?.textContent).toContain('Court 2')
    expect(home.querySelector('[data-home-match="done"]')?.textContent).toContain(en.personal.win)
  })
  it.each([null, 5])('puts the selected player first on the left with the correct score (mixer sequence %s)', mixerSequence => {
    state.playerId = 'd'
    state.matches = [fixture('completed', {
      status: 'completed', winner_team_id: 'home', home_score: 11, away_score: 7, mixer_sequence_number: mixerSequence,
    })]
    const home = render('Home')
    expect(matchLabel(home.querySelector('[data-home-match] button')!)).toBe('DC7 – 11LossAB')
    expect(home.querySelector('[aria-pressed=true]')?.textContent).toContain('D')
    const recap = home.querySelector('section[aria-live="polite"]')!
    expect(recap.textContent).toContain('0% win rate')
    expect(recap.textContent).toContain('0W · 1L')
  })
  it('lets ranked players copy a recap without exposing rating or waiting for rating history', () => {
    state.leagueId = rankedLeague
    state.playerId = 'a'
    state.matches = [fixture('completed', { status: 'completed', winner_team_id: 'home', home_score: 11, away_score: 8 })]
    const home = render('Home')
    expect(home.textContent).not.toContain(en.personal.ratingChange)
    const copy = [...home.querySelectorAll('button')].find(button => button.textContent === en.personal.copyRecap)
    expect(copy?.disabled).toBe(false)
  })
})

describe('match presentation', () => {
  it('mirrors both score and lineup without changing score-entry data', () => {
    const original = fixture('away', { home_score: 7, away_score: 11, winner_team_id: 'away', status: 'completed' })
    const display = orientedMatch(original, 'd')
    expect(display.home_team_id).toBe(display.winner_team_id)
    expect(display.home_team.players?.map(p => p.pool_player_id)).toEqual(['d','c'])
    expect([display.home_score, display.away_score]).toEqual([11,7])
    expect([original.home_score, original.away_score]).toEqual([7,11])
    expect(original.away_pool_player_ids).toEqual(['c','d'])
  })
  it('keeps forfeits in history, excludes cancellations from progress and sorts newest first', () => {
    const matches = [
      fixture('old', { status: 'completed', result_recorded_at: '2026-01-01' }),
      fixture('void', { status: 'cancelled' }),
      fixture('new', { status: 'forfeit', result_recorded_at: '2026-02-01' }),
      fixture('later'),
      fixture('queue', { live_status: 'up_next', round_number: 2, home_team: { ...fixture('q').home_team, players: [] }, away_team: { ...fixture('q').away_team, players: [] } }),
    ]
    const feed = matchFeed(matches, [])
    expect(feed.completed.map(m => m.id)).toEqual(['new','old'])
    expect(feed.scheduled.map(m => m.id)).toEqual(['queue','later'])
    expect(feed.cancelled.map(m => m.id)).toEqual(['void'])
    expect(progress(matches)).toEqual({ done: 2, total: 4, percent: 50 })
    expect(progress([]).percent).toBe(0)
  })
})
