import { expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { MatchCard } from './MatchCard'
import { resolveSideHonor } from '../hooks/useMatchPlayerMeta'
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
    selectedSeason: { id: 's1', name: 'Season 1', status: 'active', format: 'round_robin' },
    isSelectedSeasonActive: true,
  }),
}))
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ isAdmin: false, user: null }),
}))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params?.count != null ? `${key}:${params.count}` : key,
    i18n: { language: 'en' },
  }),
}))

const sampleMatch: MatchWithTeams = {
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
  home_pool_player_ids: ['p1', 'p2'],
  away_pool_player_ids: ['p3', 'p4'],
  created_at: '2026-12-01T00:00:00Z',
  home_team: {
    id: 't1',
    name: 'Apex Smash',
    color: '#2563eb',
    players: [
      { pool_player_id: 'p1', name: 'Hoang Nam', rating: 1920, is_present: true, duel_rank: null },
      { pool_player_id: 'p2', name: 'Duc Anh', rating: 1710, is_present: true, duel_rank: null },
    ],
  },
  away_team: {
    id: 't2',
    name: 'Shadow Volley',
    color: '#ea580c',
    players: [
      { pool_player_id: 'p3', name: 'Kizaru', rating: 1620, is_present: true, duel_rank: null },
      { pool_player_id: 'p4', name: 'Rookie', rating: 1500, is_present: true, duel_rank: null },
    ],
  },
  winner: null,
}

it('renders dark fantasy honor backdrop, 3D rank crests, and player avatars when ranked honor players clash', () => {
  mockMeta.rankingsById = new Map<string, PlayerRankingRow>([
    [
      'p1',
      {
        id: 'p1',
        rank: 1,
        name: 'Hoang Nam',
        avatarUrl: 'https://example.supabase.co/storage/v1/object/public/player-avatars/p1/avatar?v=1',
        status: 'active',
        rating: 1920,
        ratingDeviation: 50,
        conservativeRating: 1770,
        matchesPlayed: 14,
        provisional: false,
        volatility: 0.06,
        title: null,
        ranked: {
          q: 1,
          rp: 2350,
          official: 2350,
          delta: 18,
          movement: 0,
          wins: 10,
          points: {},
          placements: ['W', 'W', 'W', 'W', 'W'],
          openings: { 1: 1500 },
        },
      },
    ],
    [
      'p3',
      {
        id: 'p3',
        rank: 2,
        name: 'Kizaru',
        status: 'active',
        rating: 1620,
        ratingDeviation: 60,
        conservativeRating: 1440,
        matchesPlayed: 10,
        provisional: false,
        volatility: 0.06,
        title: null,
        ranked: {
          q: 1,
          rp: 1920,
          official: 1820,
          delta: 22,
          movement: 1,
          wins: 12,
          streakArrows: 2,
          points: {},
          placements: ['W', 'W', 'W', 'W', 'L'],
          openings: { 1: 1500 },
        },
      },
    ],
    [
      'p4',
      {
        id: 'p4',
        rank: null,
        name: 'Rookie',
        status: 'active',
        rating: 1500,
        ratingDeviation: 250,
        conservativeRating: 750,
        matchesPlayed: 2,
        provisional: true,
        volatility: 0.06,
        title: null,
        ranked: {
          q: 1,
          rp: 1500,
          official: 1500,
          delta: 0,
          movement: 0,
          wins: 1,
          points: {},
          placements: ['W', 'L'],
          openings: { 1: 1500 },
        },
      },
    ],
  ])
  mockMeta.honors = {
    top1: { playerId: 'p1', count: 2, stage: 2 },
    top2: { playerId: 'p3' },
    top3: null,
    streak: { playerId: 'p3', count: 4, stage: 2 },
    byPlayerId: {
      p1: { podium: { kind: 'top1', count: 2, stage: 2 }, streak: null },
      p3: { podium: { kind: 'top2' }, streak: { count: 4, stage: 2 } },
    },
  }

  const html = renderToStaticMarkup(
    <MemoryRouter>
      <MatchCard match={sampleMatch} showForm={false} />
    </MemoryRouter>,
  )

  expect(html).toContain('data-match-honor="true"')
  expect(html).toContain('honor-edge-gleam')
  expect(html).toContain('player-avatars/p1/avatar')
  expect(html).toContain('matchHonors.top1.title II')
  expect(html).toContain('matchHonors.top2.detail')
  expect(html).toContain('matchHonors.streak.detail:4')
  expect(html).toContain('aria-label="Win streak active"')
  expect(html).not.toContain('4W')
  expect(html).toContain('lol_grandmaster.png')
  expect(html).toContain('lol_emerald.png')
  expect(html).not.toContain('lol_gold.png')
  expect(html).toContain('?')
})

it('renders a standard obsidian match card without honor shaders when no honor players are present', () => {
  mockMeta.rankingsById = new Map()
  mockMeta.honors = { top1: null, top2: null, top3: null, streak: null, byPlayerId: {} }

  const html = renderToStaticMarkup(
    <MemoryRouter>
      <MatchCard match={sampleMatch} showForm={false} />
    </MemoryRouter>,
  )

  expect(html).not.toContain('data-match-honor="true"')
  expect(html).not.toContain('honor-edge-gleam')
  expect(html).toContain('Hoang Nam')
  expect(html).toContain('Shadow Volley')
})

it('splits the side diagonally with distinct top and bottom trims when Top 2 and Top 3 share a team', () => {
  const honors: RankingHonors = {
    top1: null,
    top2: { playerId: 'p1' },
    top3: { playerId: 'p2' },
    streak: null,
    byPlayerId: {
      p1: { podium: { kind: 'top2' }, streak: null },
      p2: { podium: { kind: 'top3' }, streak: null },
    },
  }

  const splitForward = resolveSideHonor(['p1', 'p2'], honors)
  expect(splitForward.hasSplit).toBe(true)
  expect(splitForward.podiumMode).toBe(2)
  expect(splitForward.topPodiumMode).toBe(2)
  expect(splitForward.bottomPodiumMode).toBe(3)

  const splitReversed = resolveSideHonor(['p2', 'p1'], honors)
  expect(splitReversed.hasSplit).toBe(true)
  expect(splitReversed.podiumMode).toBe(2)
  expect(splitReversed.topPodiumMode).toBe(3)
  expect(splitReversed.bottomPodiumMode).toBe(2)

  const singleOnly = resolveSideHonor(['p1', 'p4'], honors)
  expect(singleOnly.hasSplit).toBe(false)
  expect(singleOnly.topPodiumMode).toBe(2)
  expect(singleOnly.bottomPodiumMode).toBe(0)

  mockMeta.rankingsById = new Map()
  mockMeta.honors = honors

  const html = renderToStaticMarkup(
    <MemoryRouter>
      <MatchCard match={sampleMatch} showForm={false} />
    </MemoryRouter>,
  )

  expect(html).toContain('data-match-honor="true"')
  expect(html).toContain('data-honor-divider="home"')
  expect(html).not.toContain('data-honor-divider="away"')
  expect(html).toContain('#d86e58')
  expect(html).toContain('#7ca5c4')
  expect(html).toContain('matchHonors.top2.detail')
  expect(html).toContain('matchHonors.top3.detail')
})

it('layers a streak under Oracle and splits Oracle cleanly beside podium, Giant Slayer, or Frostbite teammates', () => {
  const honors: RankingHonors = {
    top1: null,
    top2: null,
    top3: null,
    streak: null,
    byPlayerId: {
      bettor: {
        podium: null,
        streak: { stage: 3, count: 5 },
        betting: { stage: 3, count: 3, latestNetProfit: '20000', latestSeasonName: 'Tournament 12' },
      },
      general: { podium: { kind: 'top2', stage: 4 }, streak: { stage: 2, count: 4 } },
      slayer: { podium: null, streak: null, giantSlayer: { stage: 3, kills: 6, top1Kills: 1 } },
      frost: { podium: null, streak: null, frostbite: { stage: 4, shutdowns: 4, maxStreakSnapped: 5 } },
    },
  }
  const standalone = resolveSideHonor(['bettor'], honors)
  expect(standalone.portraits).toEqual([{ kind: 'betting', stage: 3 }])
  expect(standalone.hasHonor).toBe(true)
  expect(standalone.fireStage).toBe(3)
  const shared = resolveSideHonor(['bettor', 'general'], honors)
  expect(shared.portraits).toEqual([
    { kind: 'betting', stage: 3 },
    { kind: 'top2', stage: 4 },
  ])
  expect(shared.primaryEntry?.betting?.stage).toBe(3)
  expect(shared.fireStage).toBe(3)
  expect(resolveSideHonor(['bettor', 'slayer'], honors).portraits).toEqual([
    { kind: 'betting', stage: 3 },
    { kind: 'giantSlayer', stage: 3 },
  ])
  expect(resolveSideHonor(['bettor', 'frost'], honors).portraits).toEqual([
    { kind: 'betting', stage: 3 },
    { kind: 'frostbite', stage: 4 },
  ])
  expect(resolveSideHonor(['bettor', 'frost'], honors).frostbiteStage).toBe(4)

  const execHonors: RankingHonors = {
    ...honors,
    executioner: { playerId: 'exec', count: 5, stage: 5 },
  }
  const execSide = resolveSideHonor(['exec'], execHonors)
  expect(execSide.hasHonor).toBe(true)
  expect(execSide.executionerStage).toBe(5)
})

it('renders an individual mobile score and a linked, unabridged name for each team', () => {
  mockMeta.honors = { top1: null, top2: null, top3: null, streak: null, byPlayerId: {} }
  const longName = '🪽 Nguyễn Trường Giang 💫 Tour'
  const match: MatchWithTeams = {
    ...sampleMatch,
    status: 'completed',
    home_score: 15,
    away_score: 13,
    winner_team_id: sampleMatch.home_team_id,
    home_team: {
      ...sampleMatch.home_team,
      players: [{ ...sampleMatch.home_team.players![0]!, name: longName }],
    },
  }
  const html = renderToStaticMarkup(
    <MemoryRouter><MatchCard match={match} showForm={false} /></MemoryRouter>,
  )
  expect(html).toContain('data-match-side="home"')
  expect(html).toContain('data-match-side="away"')
  expect(html.match(/data-match-team-score/g)).toHaveLength(2)
  expect(html).toContain('15 : 13')
  expect(html).toContain('href="/players/p1"')
  expect(html).toContain(longName)
})

it('shows the actual shutout count beyond max animation level and explains Top 3 wins', () => {
  mockMeta.honors = {
    top1: null, top2: null, top3: null, streak: null,
    executioner: { playerId: 'p4', stage: 5, count: 8 },
    byPlayerId: {
      p3: { podium: null, streak: null, giantSlayer: { stage: 3, kills: 6, top1Kills: 2 } },
    },
  }
  const html = renderToStaticMarkup(
    <MemoryRouter><MatchCard match={sampleMatch} showForm={false} /></MemoryRouter>,
  )
  expect(html).toContain('matchHonors.executioner.title V')
  expect(html).toContain('matchHonors.executioner.detail:8')
  expect(html).toContain('matchHonors.giantSlayer.detail:6')
})

it('uses precomputed global win probability, flips it for away focusPlayer, and omits rating numbers and caption', () => {
  mockMeta.rankingsById = new Map()
  mockMeta.honors = { top1: null, top2: null, top3: null, streak: null, byPlayerId: {} }

  const match: MatchWithTeams = {
    ...sampleMatch,
    home_win_probability: 0.32,
  }

  const defaultHtml = renderToStaticMarkup(
    <MemoryRouter>
      <MatchCard match={match} showForm={false} />
    </MemoryRouter>,
  )
  expect(defaultHtml).toContain('32%')
  expect(defaultHtml).toContain('68%')
  expect(defaultHtml).not.toContain('matches.averageRating')
  expect(defaultHtml).not.toContain('(1815)')
  expect(defaultHtml).not.toContain('(1560)')

  const flippedHtml = renderToStaticMarkup(
    <MemoryRouter>
      <MatchCard match={match} focusPlayer="p3" showForm={false} />
    </MemoryRouter>,
  )
  expect(flippedHtml).toContain('68%')
  expect(flippedHtml).toContain('32%')
  expect(flippedHtml.indexOf('68%')).toBeLessThan(flippedHtml.indexOf('32%'))
})
