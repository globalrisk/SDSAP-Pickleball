import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { I18nextProvider } from 'react-i18next'
import { createInstance } from 'i18next'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import en from '../i18n/locales/en.json'
import { rankedLeague } from '../lib/ranked'
import type { MatchWithTeams, PlayerProfile, PoolPlayer, Season } from '../types'
const state = vi.hoisted(() => ({ leagueId: 'league', user: { id: 'user', email: 'private@example.test' } as { id: string; email: string } | null, admin: false, account: null as { playerId: string; name: string; avatarUrl?: string | null } | null, players: [] as PoolPlayer[], profile: null as PlayerProfile | null, season: null as Season | null, matches: [] as MatchWithTeams[], profileCalls: 0, pointsCalls: 0 }))
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: state.user, isAdmin: state.admin, isLoading: false, changePassword: vi.fn() }) }))
vi.mock('../context/LeagueContext', () => ({ useLeague: () => ({ league: { id: state.leagueId, name: 'Current league' }, leaguePath: (path = '') => `/leagues/current${path}` }) }))
vi.mock('../context/SeasonContext', () => ({ useSeason: () => ({ selectedSeason: state.season, isLoading: false, isError: false }) }))
vi.mock('../hooks/useBets', () => ({
  useMyPlayerAccount: () => ({ data: state.account, isSuccess: true, isLoading: false, isError: false }),
  useBetData: () => { state.pointsCalls++; return { wallet: { data: { balance: '1000', available: '750', reserved: '250', owed: '0' } }, history: { data: [] } } },
}))
vi.mock('../hooks/usePlayerPool', () => ({ usePlayerPool: () => ({ data: state.players, isLoading: false, isError: false }) }))
vi.mock('../hooks/usePlayerProfile', () => ({ usePlayerProfile: () => { state.profileCalls++; return { data: state.profile, isLoading: false, isError: false } } }))
vi.mock('../hooks/useMatches', () => ({ useMatches: () => ({ data: state.matches, isLoading: false, isError: false }) }))
vi.mock('../hooks/useTournamentRealtime', () => ({ useTournamentRealtime: () => {} }))
import { MyProfilePage } from './MyProfile'
import { SignedInRoute } from '../components/SignedInRoute'

const i18n = createInstance()
await i18n.init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } })
const member: PoolPlayer = { id: 'player', name: 'Linked player', status: 'active', rating: 1500, initial_rating: 1500, rating_deviation: 275, volatility: 0, created_at: '' }
const profile: PlayerProfile = { id: 'player', name: 'Linked player', rating: 1500, initialRating: 1500, ratingDeviation: 275, rank: null, provisional: true, played: 0, wins: 0, losses: 0, winRate: 0, form: [], ratingDelta: 0, history: [], title: null, funStats: { currentStreak: null, bestPartner: null, toughestOpponent: null, biggestSwing: null }, rivalries: { nemesis: null, favoriteOpponent: null, byOpponent: [] } }
const render = (tab = 'overview', guarded = false, scope?: string) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><I18nextProvider i18n={i18n}><MemoryRouter initialEntries={[`/leagues/current/me?tab=${tab}${scope ? `&scope=${scope}` : ''}`]}>{guarded ? <SignedInRoute><MyProfilePage /></SignedInRoute> : <MyProfilePage />}</MemoryRouter></I18nextProvider></QueryClientProvider>)
beforeEach(() => { state.leagueId = 'league'; state.user = { id: 'user', email: 'private@example.test' }; state.admin = false; state.account = null; state.players = []; state.profile = profile; state.season = null; state.matches = []; state.profileCalls = 0; state.pointsCalls = 0 })
describe('Personal hub identity and membership boundaries', () => {
  it('does not render the private hub for a signed-out visitor', () => {
    state.user = null
    expect(render('points', true)).not.toContain('My Profile')
    expect(state.pointsCalls).toBe(0)
  })
  it('shows unlinked guidance without requesting stats or wallets', () => {
    expect(render('points')).toContain('Ask an administrator')
    expect(state.pointsCalls).toBe(0); expect(state.profileCalls).toBe(0)
    expect(render('settings')).toContain('private@example.test')
    expect(render('settings')).toContain('Change password')
    expect(render('settings')).not.toContain('Save player name')
    expect(render('settings')).not.toContain('Profile picture')
  })
  it('keeps settings available to a linked non-member while gating league data', () => {
    state.account = { playerId: 'other-player', name: 'Another player', avatarUrl: 'https://example.supabase.co/storage/v1/object/public/player-avatars/other-player/avatar?v=1' }
    expect(render('points')).toContain('not a member of Current league')
    expect(state.pointsCalls).toBe(0); expect(state.profileCalls).toBe(0)
    const settingsHtml = render('settings')
    expect(settingsHtml).toContain('Another player')
    expect(settingsHtml).toContain('Profile picture')
    expect(settingsHtml).toContain('Remove photo')
    expect(settingsHtml).toContain('Save player name')
    expect(settingsHtml).toContain('https://example.supabase.co/storage/v1/object/public/player-avatars/other-player/avatar?v=1')
  })
  it('uses the owned identity, keeps email in settings, and renders inactive history', () => {
    state.account = { playerId: 'player', name: 'Linked player' }
    state.players = [{ ...member, status: 'inactive' }]
    const html = render()
    expect(html).toContain('Linked player')
    expect(html).toContain('membership is inactive')
    expect(html).toContain('Current rating')
    expect(html).toContain(en.me.matchesPlayed)
    expect(render('stats')).toContain(en.profile.historyTitle)
    expect(html).not.toContain('Player skills')
    expect(render('stats')).not.toContain('Player skills')
    expect(html).not.toContain('private@example.test')
    expect(render('points')).toContain('750')
    expect(state.pointsCalls).toBe(1)
  })
  it('provides administrator username settings without requiring a player link', () => {
    state.admin = true
    const html = render('settings')
    expect(html).toContain('Manage administrator username')
    expect(html).toContain('/leagues/current/account')
    expect(state.profileCalls).toBe(0)
  })
  it('hides the ranked league’s rating values even before ranked progress is available', () => {
    state.leagueId = rankedLeague
    state.account = { playerId: member.id, name: member.name }
    state.players = [member]
    state.profile = { ...profile, rating: 9421, ratingDelta: 773, funStats: { ...profile.funStats, biggestSwing: { delta: 553, result: null, partnerName: null, opponentNames: [], scoreLabel: null, seasonName: null, resultRecordedAt: null } } }
    const html = render('stats')
    expect(html).toContain(en.me.matchesPlayed)
    expect(html).not.toMatch(/9421|773|553|RP —/)
    expect(html).not.toContain(en.profile.biggestSwingLabel)
    expect(html).not.toContain(en.profile.historyTitle)
  })

  it('uses expandable rows for every match status on both tabs and limits RP to rated results', () => {
    state.leagueId = rankedLeague
    state.account = { playerId: member.id, name: member.name }
    state.players = [member]
    state.season = { id: 'tournament', league_id: rankedLeague, name: 'Tournament 1', status: 'active', starts_at: '', ends_at: null, created_at: '', live_court_count: 1 }
    const home = { id: 'home', name: 'Home', color: '', players: [{ name: member.name, pool_player_id: member.id, is_present: true }, { name: 'An', pool_player_id: 'partner', is_present: true }] }
    const away = { id: 'away', name: 'Away', color: '', players: [{ name: 'Minh', pool_player_id: 'minh', is_present: true }, { name: 'Bao', pool_player_id: 'bao', is_present: true }] }
    const win: MatchWithTeams = {
      id: 'win', season_id: 'tournament', home_team_id: home.id, away_team_id: away.id,
      status: 'completed', live_status: 'available', live_court_number: null,
      home_score: 11, away_score: 7, winner_team_id: home.id, round_number: 6,
      home_pool_player_ids: [member.id, 'partner'], away_pool_player_ids: ['minh', 'bao'],
      result_recorded_at: '2026-12-18T12:00:00Z', created_at: '', winner: home, home_team: home, away_team: away,
    }
    state.matches = [
      win,
      { ...win, id: 'loss', winner_team_id: away.id, winner: away, home_score: 8, away_score: 11, round_number: 5, result_recorded_at: '2026-12-17T12:00:00Z' },
      { ...win, id: 'forfeit', status: 'forfeit', home_score: null, away_score: null },
      { ...win, id: 'cancelled', status: 'cancelled', winner_team_id: null, winner: null, home_score: null, away_score: null },
      { ...win, id: 'other', season_id: 'other-tournament' },
    ]
    state.profile = {
      ...profile,
      ranked: {
        q: 1, rp: 1477, official: 1458, placements: ['W', 'W', 'L', 'W', 'W'], placementRp: 1440, wins: 6,
        movement: 0, delta: 19, openings: { 1: 1400 },
        points: {
          win: { q: 1, rp: 1477, delta: 19 }, loss: { q: 1, rp: 1458, delta: -12 },
          forfeit: { q: 1, rp: 1507, delta: 77 }, cancelled: { q: 1, rp: 1510, delta: 74 },
          other: { q: 1, rp: 1600, delta: 99 },
        },
      },
    }
    const html = render('matches')
    expect(html).toContain(en.me.rankedHistory.title)
    expect(html).toContain(en.me.rankedHistory.completed)
    expect(html).toContain('23 RP to Platinum II')
    expect(html).toContain('+19 RP')
    expect(html).toMatch(/[−-]12 RP/)
    expect(html).toContain(en.me.rankedHistory.unrated)
    expect(html).not.toMatch(/(?:74|77|99|1477) RP/)
    const overview = render('overview')
    const summaries = (markup: string) => markup.match(/<summary\b.*?<\/summary>/gs) ?? []
    expect(summaries(overview)).toHaveLength(2)
    expect(summaries(overview)).toEqual(summaries(html).slice(0, 2))
    expect(overview).toContain(en.me.allMyMatches)
    expect(summaries(html)).toHaveLength(4)
    expect(html).toContain(en.status.cancelled)
    expect(html).toContain(en.personal.forfeit)

    const scheduled: MatchWithTeams = {
      ...win, status: 'scheduled', winner: null, winner_team_id: null,
      home_score: null, away_score: null, result_recorded_at: null,
    }
    for (const [live_status, label] of [
      ['available', en.home.scheduled], ['playing', en.me.matchGroups.playing], ['up_next', en.me.matchGroups.upNext],
    ] as const) {
      state.matches = [{ ...scheduled, live_status, live_court_number: live_status === 'playing' ? 2 : null }]
      for (const tab of ['overview', 'matches']) {
        const card = render(tab).match(/<details\b.*?<\/details>/s)?.[0] ?? ''
        expect(card).toContain(label)
        expect(card).toContain('Minh &amp; Bao')
        expect(card).toContain('An')
        expect(card).not.toContain('RP')
        if (live_status === 'playing') expect(card).toContain('Court 2')
      }
    }
  })

  it('offers Ranked season and Selected tournament scopes in ranked leagues and aggregates ranked season stats', () => {
    state.leagueId = rankedLeague
    state.account = { playerId: member.id, name: member.name }
    state.players = [member, { ...member, id: 'partner', name: 'An' }, { ...member, id: 'minh', name: 'Minh' }, { ...member, id: 'bao', name: 'Bao' }]
    state.season = { id: 'tournament-2', league_id: rankedLeague, name: 'Tournament 2', status: 'active', starts_at: '', ends_at: null, created_at: '', live_court_count: 1 }
    state.profile = {
      ...profile,
      ranked: {
        q: 2, rp: 1510, official: 1510, placements: ['W', 'W', 'L', 'W', 'W'], placementRp: 1480, wins: 2,
        movement: 0, delta: 10, openings: { 1: 1400, 2: 1450 },
        points: {
          old: { q: 1, rp: 1420, delta: 20 },
          t1: { q: 2, rp: 1475, delta: 25 },
          t2: { q: 2, rp: 1510, delta: 35 },
        },
      },
      matchEvents: [
        { matchId: 'old', seasonId: 't0', seasonName: 'Old', result: 'L', partnerPoolId: 'partner', partnerName: 'An', opponentPoolIds: ['minh', 'bao'], opponentNames: ['Minh', 'Bao'], scoreLabel: '7-11', resultRecordedAt: '2026-09-01T10:00:00Z', homeTeamId: 'h', awayTeamId: 'a', winnerTeamId: 'a', onHome: true },
        { matchId: 't1', seasonId: 'tournament-1', seasonName: 'Tournament 1', result: 'W', partnerPoolId: 'partner', partnerName: 'An', opponentPoolIds: ['minh', 'bao'], opponentNames: ['Minh', 'Bao'], scoreLabel: '11-8', resultRecordedAt: '2026-11-01T10:00:00Z', homeTeamId: 'h', awayTeamId: 'a', winnerTeamId: 'h', onHome: true },
        { matchId: 't2', seasonId: 'tournament-2', seasonName: 'Tournament 2', result: 'W', partnerPoolId: 'partner', partnerName: 'An', opponentPoolIds: ['minh', 'bao'], opponentNames: ['Minh', 'Bao'], scoreLabel: '11-6', resultRecordedAt: '2026-12-01T10:00:00Z', homeTeamId: 'h', awayTeamId: 'a', winnerTeamId: 'h', onHome: true },
      ],
    }
    const rankedHtml = render('stats', false, 'ranked')
    expect(rankedHtml).toContain(en.me.allTime)
    expect(rankedHtml).toContain(en.me.rankedSeason)
    expect(rankedHtml).toContain(en.me.selectedTournament)
    expect(rankedHtml).not.toContain(en.me.selectedSeason)
    expect(rankedHtml).toContain('Ranked Season 2')
    expect(rankedHtml).toContain('2–0')
    expect(rankedHtml).toContain('100%')
    expect(render('overview')).toContain(en.me.tournamentMatches)
  })
})
