// @vitest-environment jsdom
import type { ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MatchWithTeams, PoolPlayer } from '../types'
import en from '../i18n/locales/en.json'
import { seasonMatchPlayers } from '../lib/playerMatches'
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
vi.mock('../hooks/useTeams', () => ({ useTeams: () => ({ data: [] }) }))
vi.mock('../hooks/usePlayerPreference', () => ({ usePlayerPreference: () => ({ playerId: state.playerId, remember: true, storageAvailable: true, selectPlayer: vi.fn(), setRemember: vi.fn() }) }))
vi.mock('../hooks/usePlayerProfile', () => ({ usePlayerProfile: () => ({ data: { history: [], rivalries: { byOpponent: [] } } }) }))
vi.mock('../hooks/useTournamentRealtime', () => ({ useTournamentRealtime: vi.fn() }))
vi.mock('../hooks/useBets', () => ({ useBetData: () => ({ account: {}, wallet: {}, bets: { data: [] } }) }))
vi.mock('../lib/confirmation', () => ({ useConfirm: () => async () => false }))
vi.mock('../components/PlayerPicker', () => ({ PlayerPicker: ({players,value}:{players:{id:string,name:string}[],value:string}) => <select value={value} onChange={()=>{}}><option value="" />{players.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select> }))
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
  return [...container.querySelectorAll('select option')].map(option => (option as HTMLOptionElement).value).filter(id => id && id !== 'all')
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
  it('limits the dashboard while keeping direct fixture and filtered links', () => {
    state.playerId = 'a'
    state.matches = Array.from({length:10},(_,index)=>fixture('game'+index, {
      round_number:index, status:index<5?'completed':'scheduled',
    }))
    const home = render('Home')
    expect(home.querySelectorAll('[data-home-match]')).toHaveLength(6)
    expect(home.querySelector('a[href*="match=game5"]')).toBeTruthy()
    expect(home.querySelector('a[href*="status=results"]')).toBeTruthy()
    expect(home.querySelector('a[href*="status=upcoming"]')).toBeTruthy()
  })
  it('Home ignores a remembered nonparticipant and restores them in their season', () => {
    state.playerId = 'e'
    const home = render('Home')
    expect(home.querySelector('select')?.value).toBe('')
    expect(home.textContent).toContain(en.personal.playerUnavailable)
    state.seasonId = 's2'
    expect(render('Home').querySelector('select')?.value).toBe('e')
  })
  it('keeps archived participants even if now inactive and resolves snapshot names from the pool', () => {
    state.pool[0]!.status = 'inactive'; state.pool[0]!.name = 'Renamed player'
    state.matches = [fixture('historical', { home_team: { id: 'home', name: 'Home', color: '', players: [] } })]
    for (const page of ['Home', 'Matches'] as const) {
      const view = render(page)
      expect(optionIds(view)).toEqual(['b', 'c', 'd', 'a'])
      expect(view.querySelector('option[value="a"]')?.textContent).toBe('Renamed player')
    }
  })
  it('retains fixed-pair legacy fixtures and never falls back to the whole league', () => {
    const legacy = fixture('legacy', { home_pool_player_ids: null, away_pool_player_ids: null })
    legacy.home_team.players = legacy.home_team.players!.slice(0, 2)
    expect(seasonMatchPlayers([legacy], 's1', state.pool).map(player => player.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(seasonMatchPlayers([legacy], undefined, state.pool)).toEqual([])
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
    expect(home.querySelectorAll('a[href="/login"]')).toHaveLength(1)
    expect(home.textContent).toContain('2 matches left')
    expect(home.textContent).toContain(en.personal.flexibleOrder)
    expect(home.querySelectorAll('[data-home-match]')[1].getAttribute('data-home-match')).toBe('later')
    expect(home.textContent).not.toContain(en.personal.upNext)
  })
  it('prioritizes a live court and keeps completed games below the schedule', () => {
    vi.mocked(useRankingHonors).mockReturnValueOnce({
      ...EMPTY_RANKING_HONORS,
      byPlayerId: { a: { podium: null, streak: { count: 6, stage: 3 } } },
    })
    state.playerId = 'a'
    state.matches = [
      fixture('done', { status: 'completed', home_score: 11, away_score: 9, winner_team_id: 'home' }),
      fixture('later'),
      fixture('live', { live_status: 'playing', live_court_number: 2, round_number: 3 }),
    ]
    const home = render('Home')
    expect([...home.querySelectorAll('[data-home-match]')].map(card => card.getAttribute('data-home-match'))).toEqual(['live', 'later', 'done'])
    expect(home.querySelector('[data-home-match="live"]')?.textContent).toContain('Court 2')
    expect(home.querySelector('[data-home-match="live"] [data-on-fire-stage="3"]')).toBeTruthy()
    expect(home.querySelector('[data-home-match="live"] [data-fire-mode="subtle"]')).toBeNull()
    expect(home.querySelector('[data-home-match="done"]')?.textContent).toContain(en.personal.win)
  })
  it.each([null, 5])('puts the selected player first on the left with the correct score (mixer sequence %s)', mixerSequence => {
    state.playerId = 'd'
    state.matches = [fixture('completed', {
      status: 'completed', winner_team_id: 'home', home_score: 11, away_score: 7, mixer_sequence_number: mixerSequence,
    })]
    const home = render('Home')
    const left = home.querySelector('[data-home-match-side="left"]')
    const right = home.querySelector('[data-home-match-side="right"]')
    expect(left?.textContent).toContain(en.personal.yourPair)
    expect(left?.querySelector('li')?.textContent).toContain('D')
    expect(left?.querySelector('[aria-label="Away, score 7"]')?.textContent).toBe('7')
    expect(right?.querySelector('[aria-label="Home, score 11"]')?.textContent).toBe('11')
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
