import { describe, expect, it } from 'vitest'
import {
  applyHonorShowcase,
  bettingStageForCount,
  buildRatingPreTournamentTop3,
  computeActiveWinStreaks,
  computeFrostbiteStats,
  countExecutionerWins,
  countPodiumFinishes,
  computeGiantSlayerStats,
  computeRankedTournamentPodiums,
  computeRankedPreTournamentTop3,
  computeTournamentPodiumSnapshots,
  frostbiteStageForCount,
  getExclusiveHonorTheme,
  giantSlayerStageForCount,
  HONOR_SHOWCASE_END_MS,
  HONOR_SHOWCASE_START_MS,
  resolveRankingHonors,
  streakStageForCount,
  podiumStageForCount,
  visibleBettingHonor,
} from './rankingHonors'
import { ladder } from './ranked'
import type { FinishedMatchForRatings } from './ratingReplay'
import type { PlayerRankingRow } from '../types'

function makeRow(overrides: Partial<PlayerRankingRow> & { id: string }): PlayerRankingRow {
  return {
    rank: 1,
    name: overrides.id,
    status: 'active',
    rating: 1600,
    ratingDeviation: 60,
    conservativeRating: 1420,
    matchesPlayed: 10,
    provisional: false,
    volatility: 0.06,
    title: null,
    ...overrides,
  }
}

function makeMatch(
  id: string,
  winners: [string, string],
  losers: [string, string],
  seasonId = 's1',
): FinishedMatchForRatings {
  return {
    id,
    season_id: seasonId,
    season_starts_at: '2026-01-01T00:00:00Z',
    result_recorded_at: '2026-01-01T00:00:00Z',
    winner_team_id: 'home',
    home_team_id: 'home',
    away_team_id: 'away',
    home_score: 11,
    away_score: 7,
    home_pool_player_ids: winners,
    away_pool_player_ids: losers,
    home_players: winners.map((pool_player_id) => ({ pool_player_id })),
    away_players: losers.map((pool_player_id) => ({ pool_player_id })),
  }
}

describe('rankingHonors stages', () => {
  it('maps podium finish counts starting at 1 and caps at stage 5', () => {
    expect(podiumStageForCount(0)).toBeNull()
    expect(podiumStageForCount(1)).toBe(1)
    expect(podiumStageForCount(2)).toBe(2)
    expect(podiumStageForCount(3)).toBe(3)
    expect(podiumStageForCount(4)).toBe(4)
    expect(podiumStageForCount(5)).toBe(5)
    expect(podiumStageForCount(8)).toBe(5)
  })

  it('maps win streak counts starting at 4 and caps at stage 5 (8+)', () => {
    expect(streakStageForCount(2)).toBeNull()
    expect(streakStageForCount(3)).toBeNull()
    expect(streakStageForCount(4)).toBe(1)
    expect(streakStageForCount(5)).toBe(2)
    expect(streakStageForCount(6)).toBe(3)
    expect(streakStageForCount(7)).toBe(4)
    expect(streakStageForCount(8)).toBe(5)
    expect(streakStageForCount(12)).toBe(5)
  })

  it('maps consecutive betting tournament wins starting at 1 and caps at stage 5', () => {
    expect(bettingStageForCount(0)).toBeNull()
    expect(bettingStageForCount(1)).toBe(1)
    expect(bettingStageForCount(2)).toBe(2)
    expect(bettingStageForCount(3)).toBe(3)
    expect(bettingStageForCount(4)).toBe(4)
    expect(bettingStageForCount(5)).toBe(5)
    expect(bettingStageForCount(9)).toBe(5)
  })

  it('maps Giant Slayer kills to 5 progressive stages (2/4/6/8/10+)', () => {
    expect(giantSlayerStageForCount(0)).toBeNull()
    expect(giantSlayerStageForCount(1)).toBeNull()
    expect(giantSlayerStageForCount(2)).toBe(1)
    expect(giantSlayerStageForCount(3)).toBe(1)
    expect(giantSlayerStageForCount(4)).toBe(2)
    expect(giantSlayerStageForCount(5)).toBe(2)
    expect(giantSlayerStageForCount(6)).toBe(3)
    expect(giantSlayerStageForCount(7)).toBe(3)
    expect(giantSlayerStageForCount(8)).toBe(4)
    expect(giantSlayerStageForCount(9)).toBe(4)
    expect(giantSlayerStageForCount(10)).toBe(5)
    expect(giantSlayerStageForCount(15)).toBe(5)
  })
})

describe('countPodiumFinishes', () => {
  it('counts podium finishes at or above each role, including gaps between tournaments', () => {
    const history = [
      ['a', 'b', 'player'],
      ['a', 'player', 'b'],
      ['a', 'b', 'c'],
      ['player', 'a', 'b'],
    ]
    expect(countPodiumFinishes(history, 'player', 0)).toBe(1)
    expect(countPodiumFinishes(history, 'player', 1)).toBe(2)
    expect(countPodiumFinishes(history, 'player', 2)).toBe(3)
  })
})

describe('computeRankedTournamentPodiums', () => {
  it('uses the RP podium at each completed tournament in the current Ranked Season', () => {
    const pool = [
      { id: 'a', name: 'An', status: 'active' as const, initial_rating: 1600, rating: 1700, rating_deviation: 80, volatility: 0, created_at: '' },
      { id: 'b', name: 'Binh', status: 'active' as const, initial_rating: 1620, rating: 1650, rating_deviation: 80, volatility: 0, created_at: '' },
    ]
    const s1Matches = ['s1m1', 's1m2', 's1m3', 's1m4', 's1m5']
    const s2Matches = ['s2m1', 's2m2']
    const entries = [
      ...s1Matches.flatMap((id, i) => [
        { match_id: id, pool_player_id: 'a', rating: 1610 + i * 10 },
        { match_id: id, pool_player_id: 'b', rating: 1615 - i * 5 },
      ]),
      ...s2Matches.flatMap((id, i) => [
        { match_id: id, pool_player_id: 'a', rating: 1660 + i * 10 },
        { match_id: id, pool_player_id: 'b', rating: 1590 - i * 5 },
      ]),
    ]
    const games = [
      ...s1Matches.map((id) => ({ id, event: 's1', quarter: 1, finished: true, winners: ['a'] })),
      ...s2Matches.map((id) => ({ id, event: 's2', quarter: 1, finished: true, winners: ['a'] })),
    ]
    const rankedRows = ladder(pool, entries, games, 1)
    const completedSeasonMatchesOldestFirst = [
        { seasonId: 'pre-ranked', matchIds: ['legacy1'] },
        { seasonId: 's1', matchIds: s1Matches },
        { seasonId: 's2', matchIds: s2Matches },
    ]
    expect(computeRankedTournamentPodiums({ rows: rankedRows, rankedSeason: 1, completedSeasonMatchesOldestFirst }))
      .toEqual([['a', 'b'], ['a', 'b']])
    expect(computeRankedTournamentPodiums({ rows: rankedRows, rankedSeason: 2, completedSeasonMatchesOldestFirst }))
      .toEqual([])
  })
})

describe('computeTournamentPodiumSnapshots', () => {
  it('captures Top 3 rankings among ranked (>=5 matches) players at the end of each completed tournament', () => {
    const history = [
      ...Array.from({ length: 5 }, (_, i) => [
        { pool_player_id: 'a', match_id: `s1m${i}`, rating: 1580, sequence: i * 3 + 1 },
        { pool_player_id: 'b', match_id: `s1m${i}`, rating: 1540, sequence: i * 3 + 2 },
        { pool_player_id: 'c', match_id: `s1m${i}`, rating: 1510, sequence: i * 3 + 3 },
      ]).flat(),
      { pool_player_id: 'a', match_id: 's2m0', rating: 1620, sequence: 100 },
      { pool_player_id: 'b', match_id: 's2m0', rating: 1650, sequence: 101 },
      { pool_player_id: 'c', match_id: 's2m0', rating: 1530, sequence: 102 },
    ]
    const matchSeasonById = new Map<string, string>([
      ...Array.from({ length: 5 }, (_, i): [string, string] => [`s1m${i}`, 's1']),
      ['s2m0', 's2'],
    ])
    const snapshots = computeTournamentPodiumSnapshots({
      completedSeasonIdsOldestFirst: ['s1', 's2'],
      matchSeasonById,
      ratingHistoryChronological: history,
      playerNamesById: new Map([
        ['a', 'An'],
        ['b', 'Binh'],
        ['c', 'Chi'],
      ]),
    })
    expect(snapshots).toEqual([
      { seasonId: 's1', topIds: ['a', 'b', 'c'] },
      { seasonId: 's2', topIds: ['b', 'a', 'c'] },
    ])
  })
})

describe('computeActiveWinStreaks', () => {
  it('tracks active consecutive wins from recent matches and resets on a loss', () => {
    const matches = [
      makeMatch('m1', ['a', 'b'], ['c', 'd']),
      makeMatch('m2', ['a', 'c'], ['b', 'd']),
      makeMatch('m3', ['a', 'b'], ['c', 'd']),
      makeMatch('m4', ['a', 'd'], ['b', 'c']),
    ]
    const streaks = computeActiveWinStreaks(matches)
    expect(streaks.get('a')).toBe(4)
    expect(streaks.get('d')).toBe(1)
    expect(streaks.get('b')).toBe(0)
    expect(streaks.get('c')).toBe(0)
  })
})

describe('resolveRankingHonors', () => {
  const rows = [
    makeRow({ id: 'p1', rank: 1, rating: 1900 }),
    makeRow({ id: 'p2', rank: 2, rating: 1800 }),
    makeRow({ id: 'p3', rank: 3, rating: 1700 }),
    makeRow({ id: 'p4', rank: 4, rating: 1650 }),
    makeRow({ id: 'p5', rank: null, status: 'inactive', rating: 2000 }),
  ]

  it('assigns King, Top 2, Top 3, and allows Win Streak to overlap with Top 1', () => {
    const honors = resolveRankingHonors({
      rows,
      tournamentPodiums: Array.from({ length: 4 }, () => ['p1']),
      activeStreaks: new Map([
        ['p1', 7],
        ['p2', 4],
      ]),
    })
    expect(honors.top1).toEqual({ playerId: 'p1', count: 4, stage: 4 })
    expect(honors.top2).toEqual({ playerId: 'p2' })
    expect(honors.top3).toEqual({ playerId: 'p3' })
    expect(honors.streak).toEqual({ playerId: 'p1', count: 7, stage: 4 })
    expect(honors.byPlayerId.p1).toEqual({
      podium: { kind: 'top1', count: 4, stage: 4 },
      streak: { count: 7, stage: 4 },
    })
  })

  it('shows King I after #3, #2, #1, then Knight IV after the next #3', () => {
    const tournamentPodiums = [['p2', 'p3', 'p1'], ['p2', 'p1', 'p3'], ['p1', 'p2', 'p3']]
    const king = resolveRankingHonors({ rows, tournamentPodiums, activeStreaks: new Map() })
    expect(king.byPlayerId.p1?.podium).toEqual({ kind: 'top1', count: 1, stage: 1 })
    const knightRows = rows.map((row) => row.id === 'p1' ? { ...row, rank: 3 } :
      row.id === 'p3' ? { ...row, rank: 1 } : row)
    const knight = resolveRankingHonors({
      rows: knightRows,
      tournamentPodiums: [...tournamentPodiums, ['p3', 'p2', 'p1']],
      activeStreaks: new Map(),
    })
    expect(knight.byPlayerId.p1?.podium).toEqual({ kind: 'top3', count: 4, stage: 4 })
    expect(knight.byPlayerId.p2?.podium).toEqual({ kind: 'top2', count: 4, stage: 4 })
  })

  it('allows a non-podium player (#4) to hold a Win Streak alongside Top 1/2/3', () => {
    const honors = resolveRankingHonors({
      rows,
      tournamentPodiums: Array.from({ length: 2 }, () => ['p1']),
      activeStreaks: new Map([
        ['p1', 2],
        ['p4', 5],
      ]),
    })
    expect(honors.byPlayerId.p1).toEqual({
      podium: { kind: 'top1', count: 2, stage: 2 },
      streak: null,
    })
    expect(honors.byPlayerId.p4).toEqual({
      podium: null,
      streak: { count: 5, stage: 2 },
    })
  })

  it('animates tied players and uses higher rank for the summary', () => {
    const honors = resolveRankingHonors({
      rows,
      activeStreaks: new Map([
        ['p4', 5],
        ['p2', 5],
      ]),
    })
    expect(honors.streak).toEqual({ playerId: 'p2', count: 5, stage: 2 })
    expect(honors.byPlayerId.p4.streak).toEqual({ count: 5, stage: 2 })
    expect(honors.byPlayerId.p2).toEqual({
      podium: { kind: 'top2', count: 0, stage: 1 },
      streak: { count: 5, stage: 2 },
    })
  })

  it('never assigns Top 1, 2, or 3 to unranked/provisional or inactive players, while still allowing active win streaks', () => {
    const placementRows = [
      makeRow({ id: 'p1', rank: null, provisional: true, matchesPlayed: 0 }),
      makeRow({ id: 'p2', rank: null, provisional: true, matchesPlayed: 0 }),
      makeRow({ id: 'p3', rank: null, provisional: true, matchesPlayed: 0 }),
      makeRow({ id: 'p5', rank: null, status: 'inactive', matchesPlayed: 12 }),
    ]
    const honors = resolveRankingHonors({
      rows: placementRows,
      tournamentPodiums: Array.from({ length: 3 }, () => ['p1']),
      activeStreaks: new Map([
        ['p5', 9],
        ['p3', 4],
      ]),
    })
    expect(honors.top1).toBeNull()
    expect(honors.top2).toBeNull()
    expect(honors.top3).toBeNull()
    expect(honors.streak).toEqual({ playerId: 'p3', count: 4, stage: 1 })
    expect(honors.byPlayerId.p1).toBeUndefined()
    expect(honors.byPlayerId.p5).toBeUndefined()
  })

  it('awards Betting King progressively across consecutive tournament wins and overlaps with skill honors', () => {
    const honors = resolveRankingHonors({
      rows,
      activeStreaks: new Map(),
      bettingChampion: {
        playerId: 'p4',
        consecutiveCount: 3,
        latestNetProfit: '60000.000000',
        latestSeasonName: 'Season 21',
      },
    })
    expect(honors.betting).toEqual({
      playerId: 'p4',
      count: 3,
      stage: 3,
      latestNetProfit: '60000.000000',
      latestSeasonName: 'Season 21',
    })
    expect(honors.byPlayerId.p4?.betting?.stage).toBe(3)
    const theme = getExclusiveHonorTheme(honors.byPlayerId.p4!)
    expect(theme.crestClass).toBe('honor-crest-jade')
    expect(theme.trimAccent).toBe('#fde047')

    // Overlaps cleanly when the Betting King is also Top 1
    const overlapHonors = resolveRankingHonors({
      rows,
      tournamentPodiums: Array.from({ length: 2 }, () => ['p1']),
      activeStreaks: new Map(),
      bettingChampion: {
        playerId: 'p1',
        consecutiveCount: 5,
        latestNetProfit: '120000.000000',
        latestSeasonName: 'Season 22',
      },
    })
    expect(overlapHonors.byPlayerId.p1?.podium).toEqual({ kind: 'top1', count: 2, stage: 2 })
    expect(overlapHonors.byPlayerId.p1?.betting?.stage).toBe(5)
  })

  it('awards exclusive Giant Slayer to #1 non-Top-3 challenger with 2+ Top-3 kills and respects underdog tie-breakers', () => {
    const extendedRows = [
      ...rows,
      makeRow({ id: 'p6', rank: 6, rating: 1550 }),
      makeRow({ id: 'p7', rank: null, provisional: true, matchesPlayed: 2, rating: 1480 }),
    ]
    const matches = [
      // Tournament #1 (s1): no pre-tournament Top 3 exists yet -> 0 kills!
      makeMatch('s1m1', ['p4', 'p6'], ['p1', 'p2'], 's1'),
      // Tournament #2 (s2): p4 & p6 beat BOTH p1 (#1) and p2 (#2) -> +2 giant kills, +1 top1 kill each
      makeMatch('m1', ['p4', 'p6'], ['p1', 'p2'], 's2'),
      // p1 beats p2 & p3 -> p1 gets kills in raw stats, but p1 is Top 1 so excluded from Giant Slayer!
      makeMatch('m2', ['p1', 'p5'], ['p2', 'p3'], 's2'),
      // p7 (unranked challenger) beats p1 & p3 -> +2 giant kills, +1 top1 kill (even bigger underdog than #6!)
      makeMatch('m3', ['p7', 'p4'], ['p1', 'p3'], 's2'),
    ]

    const giantsBySeasonId = buildRatingPreTournamentTop3({
      completedMatchesChronological: matches,
      tournamentPodiumSnapshots: [
        { seasonId: 's1', topIds: ['p1', 'p2', 'p3'] },
      ],
    })
    expect(giantsBySeasonId.get('s1')).toEqual([])
    expect(giantsBySeasonId.get('s2')).toEqual(['p1', 'p2', 'p3'])

    const stats = computeGiantSlayerStats({
      completedMatchesChronological: matches,
      giantsBySeasonId,
    })
    expect(stats.get('p4')).toEqual({ kills: 4, top1Kills: 2, lastKillIndex: 3 })
    expect(stats.get('p6')).toEqual({ kills: 2, top1Kills: 1, lastKillIndex: 1 })
    expect(stats.get('p7')).toEqual({ kills: 2, top1Kills: 1, lastKillIndex: 3 })

    // p4 leads with 4 kills (Stage 2)
    const honors = resolveRankingHonors({
      rows: extendedRows,
      activeStreaks: new Map(),
      giantSlayerStats: stats,
    })
    expect(honors.giantSlayer).toEqual({
      playerId: 'p4',
      kills: 4,
      top1Kills: 2,
      stage: 2,
    })
    expect(honors.byPlayerId.p4?.giantSlayer).toEqual({ kills: 4, top1Kills: 2, stage: 2 })
    expect(honors.byPlayerId.p6?.giantSlayer).toBeUndefined()
    expect(honors.byPlayerId.p1?.giantSlayer).toBeUndefined()

    const theme = getExclusiveHonorTheme(honors.byPlayerId.p4!)
    expect(theme.crestClass).toBe('honor-crest-reaper')

    // Tie-breaker test: p4 (rank #4), p6 (rank #6), p7 (unranked) all tied at 6 kills & 2 top1Kills -> unranked p7 wins (biggest underdog)
    const tiedStats = new Map([
      ['p1', { kills: 12, top1Kills: 0, lastKillIndex: 9 }], // Top 1 excluded
      ['p4', { kills: 6, top1Kills: 2, lastKillIndex: 5 }],
      ['p6', { kills: 6, top1Kills: 2, lastKillIndex: 4 }],
      ['p7', { kills: 6, top1Kills: 2, lastKillIndex: 3 }],
    ])
    const tiedHonors = resolveRankingHonors({
      rows: extendedRows,
      activeStreaks: new Map(),
      giantSlayerStats: tiedStats,
    })
    expect(tiedHonors.giantSlayer?.playerId).toBe('p7')
    expect(tiedHonors.giantSlayer?.stage).toBe(3)

    // AllowedMatchIds scoping (e.g. current Ranked Season only)
    const scopedStats = computeGiantSlayerStats({
      completedMatchesChronological: matches,
      giantsBySeasonId,
      allowedMatchIds: new Set(['m3']),
    })
    expect(scopedStats.get('p4')?.kills).toBe(2)
    expect(scopedStats.get('p6')).toBeUndefined()
  })

  it('uses pre-tournament Top 3 in Ranked so Tournament #1 yields zero Giant Kills and Tournament #2 kills stay locked even if a Giant later drops', () => {
    const pool = [
      { id: 'a', name: 'An', status: 'active' as const, initial_rating: 1700, rating: 1750, rating_deviation: 80, volatility: 0, created_at: '' },
      { id: 'b', name: 'Binh', status: 'active' as const, initial_rating: 1660, rating: 1700, rating_deviation: 80, volatility: 0, created_at: '' },
      { id: 'c', name: 'Chi', status: 'active' as const, initial_rating: 1620, rating: 1580, rating_deviation: 80, volatility: 0, created_at: '' },
      { id: 'd', name: 'Duc', status: 'active' as const, initial_rating: 1560, rating: 1640, rating_deviation: 80, volatility: 0, created_at: '' },
    ]
    const s1Ids = ['s1m1', 's1m2', 's1m3', 's1m4', 's1m5']
    const s2Ids = ['s2m1', 's2m2']
    const entries = [
      // Tournament #1: a, b, c finish Top 3 (d finishes #4)
      ...s1Ids.flatMap((id, i) => [
        { match_id: id, pool_player_id: 'a', rating: 1720 + i * 5 },
        { match_id: id, pool_player_id: 'b', rating: 1680 + i * 5 },
        { match_id: id, pool_player_id: 'c', rating: 1630 + i * 5 },
        { match_id: id, pool_player_id: 'd', rating: 1560 + i * 2 },
      ]),
      // Tournament #2: d beats b & c twice -> c drops below d to #4, while d climbs to #3
      ...s2Ids.flatMap((id, i) => [
        { match_id: id, pool_player_id: 'a', rating: 1750 + i * 5 },
        { match_id: id, pool_player_id: 'b', rating: 1690 - i * 5 },
        { match_id: id, pool_player_id: 'c', rating: 1540 - i * 40 },
        { match_id: id, pool_player_id: 'd', rating: 1650 + i * 40 },
      ]),
    ]
    const games = [
      ...s1Ids.map((id) => ({ id, event: 's1', quarter: 1, finished: true, winners: ['a', 'b'] })),
      ...s2Ids.map((id) => ({ id, event: 's2', quarter: 1, finished: true, winners: ['a', 'd'] })),
    ]
    const rankedRows = ladder(pool, entries, games, 1)
    const completedMatches = [
      ...s1Ids.map((id) => makeMatch(id, ['d', 'a'], ['b', 'c'], 's1')),
      ...s2Ids.map((id) => makeMatch(id, ['a', 'd'], ['b', 'c'], 's2')),
    ]

    // After Tournament #1 ONLY: s1 has empty pre-tournament Top 3 -> 0 Giant Kills!
    const s1OnlyTop3 = computeRankedPreTournamentTop3({
      rows: rankedRows,
      completedMatchesChronological: completedMatches.slice(0, 5),
      completedSeasonIds: new Set(['s1']),
      currentQuarter: 1,
    })
    expect(s1OnlyTop3.get('s1')).toEqual([])
    const s1OnlyStats = computeGiantSlayerStats({
      completedMatchesChronological: completedMatches.slice(0, 5),
      giantsBySeasonId: s1OnlyTop3,
    })
    expect(s1OnlyStats.size).toBe(0)

    // Entering Tournament #2 (s2): s2's locked Giants are ['a', 'b', 'c'] from end of s1,
    // even though c dropped out of Top 3 by the end of s2!
    const s1AndS2Top3 = computeRankedPreTournamentTop3({
      rows: rankedRows,
      completedMatchesChronological: completedMatches,
      completedSeasonIds: new Set(['s1', 's2']),
      currentQuarter: 1,
    })
    expect(s1AndS2Top3.get('s1')).toEqual([])
    expect(s1AndS2Top3.get('s2')).toEqual(['a', 'b', 'c'])
    const stats = computeGiantSlayerStats({
      completedMatchesChronological: completedMatches,
      giantsBySeasonId: s1AndS2Top3,
    })
    // d beat both b & c in 2 matches in s2 -> 4 permanent Giant Kills (0 from s1!)
    expect(stats.get('d')).toEqual({ kills: 4, top1Kills: 0, lastKillIndex: 6 })
  })
})

it('counts exact 11–0 wins for both teammates', () => {
  const homeWin = { ...makeMatch('home-win', ['a', 'b'], ['c', 'd']), away_score: 0 }
  const awayWin = {
    ...makeMatch('away-win', ['a', 'e'], ['c', 'd']),
    winner_team_id: 'away',
    home_score: 0,
    away_score: 11,
  }
  const correctedScore = { ...homeWin, id: 'corrected', away_score: 1 }
  const differentScore = { ...awayWin, id: 'longer-match', away_score: 15 }
  const tooFewPlayers = { ...awayWin, id: 'invalid', away_pool_player_ids: null, away_players: [] }
  const previousSeasonWin = { ...homeWin, id: 'previous-season-win', season_id: 'previous' }
  const history = [...Array.from({ length: 6 }, (_, index) => ({ ...homeWin, id: `win-${index}` })),
    awayWin, correctedScore, differentScore, tooFewPlayers, previousSeasonWin]
  expect(countExecutionerWins(history, 's1')).toEqual(new Map([['a', 6], ['b', 6], ['c', 1], ['d', 1]]))
  expect(countExecutionerWins(history, null).size).toBe(0)
})

it('counts only shutouts from tournaments that belong to the current ranked season', () => {
  const period = { number: 1, started_at: '2026-12-10T00:00:00Z', ended_at: null }
  const matches = [
    { ...makeMatch('old-win', ['pain', 'partner'], ['a', 'b'], 'old-tournament'),
      result_recorded_at: '2026-12-03T00:00:00Z', away_score: 0 },
    { ...makeMatch('late-old-win', ['pain', 'partner'], ['a', 'b'], 'old-tournament'),
      result_recorded_at: '2026-12-11T00:00:00Z', away_score: 0 },
    { ...makeMatch('current-win', ['a', 'b'], ['pain', 'partner'], 'first-tournament'),
      result_recorded_at: '2026-12-12T00:00:00Z', away_score: 0 },
    { ...makeMatch('next-tournament-win', ['a', 'b'], ['pain', 'partner'], 'second-tournament'),
      result_recorded_at: '2026-12-13T00:00:00Z', away_score: 0 },
  ]
  expect(countExecutionerWins(matches.slice(0, 2), period).size).toBe(0)
  expect(countExecutionerWins(matches, period)).toEqual(new Map([['a', 2], ['b', 2]]))
})

describe('Executioner selection', () => {
  const rows = [
    makeRow({ id: 'king', rank: 1 }),
    makeRow({ id: 'fourth', rank: 4 }),
    makeRow({ id: 'fifth', rank: 5 }),
    makeRow({ id: 'inactive', rank: null, status: 'inactive' }),
    makeRow({ id: 'unranked', rank: null, provisional: true }),
  ]
  const activeStreaks = new Map<string, number>()

  it('prefers players without an animation, then the higher-ranked eligible player on tied win counts', () => {
    const executionerWins = new Map([['king', 2], ['fourth', 2], ['fifth', 2], ['inactive', 8], ['unranked', 2]])
    expect(resolveRankingHonors({ rows, activeStreaks, executionerWins }).executioner)
      .toEqual({ playerId: 'fourth', count: 2, stage: 2 })
  })

  it('uses the higher rank when the tied players both have an animation', () => {
    const executionerWins = new Map([['king', 3], ['fourth', 3]])
    const honors = resolveRankingHonors({ rows, activeStreaks: new Map([['fourth', 4]]), executionerWins })
    expect(honors.executioner).toEqual({ playerId: 'king', count: 3, stage: 3 })
  })

  it('compares actual wins before animation or rank and caps the displayed level', () => {
    const executionerWins = new Map([['king', 7], ['fourth', 6]])
    expect(resolveRankingHonors({ rows, activeStreaks, executionerWins }).executioner)
      .toEqual({ playerId: 'king', count: 7, stage: 5 })
  })
})

describe('Frostbite honor (shutting down >= 4W streaks)', () => {
  it('maps shutdown counts 1..5+ to Stages I..V', () => {
    expect(frostbiteStageForCount(0)).toBeNull()
    expect(frostbiteStageForCount(1)).toBe(1)
    expect(frostbiteStageForCount(2)).toBe(2)
    expect(frostbiteStageForCount(3)).toBe(3)
    expect(frostbiteStageForCount(4)).toBe(4)
    expect(frostbiteStageForCount(5)).toBe(5)
    expect(frostbiteStageForCount(9)).toBe(5)
  })

  it('tracks live >=4W streaks chronologically and scopes shutdown credits to allowedMatchIds', () => {
    // p1 & p2 build a 4W streak in s1, then carry it into s2 where p4 & p5 snap BOTH of them (+2 each).
    const matches = [
      makeMatch('m1', ['p1', 'p2'], ['p6', 'p7'], 's1'),
      makeMatch('m2', ['p1', 'p2'], ['p6', 'p7'], 's1'),
      makeMatch('m3', ['p1', 'p2'], ['p6', 'p7'], 's1'),
      makeMatch('extra', ['p1', 'p2'], ['p6', 'p7'], 's1'),
      // p4 & p5 snap p1 (4W) and p2 (4W) in s2
      makeMatch('m4', ['p4', 'p5'], ['p1', 'p2'], 's2'),
      // p4 & p5 beat p1 (0W) again — should NOT credit another shutdown
      makeMatch('m5', ['p4', 'p5'], ['p1', 'p6'], 's2'),
    ]

    expect(computeFrostbiteStats({
      completedMatchesChronological: matches.filter(match => match.id !== 'extra'),
      allowedMatchIds: new Set(['m4']),
    }).size).toBe(0)

    const s2Only = computeFrostbiteStats({
      completedMatchesChronological: matches,
      allowedMatchIds: new Set(['m4', 'm5']),
    })
    expect(s2Only.get('p4')).toEqual({ shutdowns: 2, maxStreakSnapped: 4, lastShutdownIndex: 4 })
    expect(s2Only.get('p5')).toEqual({ shutdowns: 2, maxStreakSnapped: 4, lastShutdownIndex: 4 })
    expect(s2Only.get('p1')).toBeUndefined()

    // Excluding m4 from allowedMatchIds yields zero shutdowns
    const s1Only = computeFrostbiteStats({
      completedMatchesChronological: matches,
      allowedMatchIds: new Set(['m1', 'm2', 'm3']),
    })
    expect(s1Only.size).toBe(0)
  })

  it('excludes Top 3, breaks doubles ties by biggest streak, recency, non-Giant-Slayer, then higher rank', () => {
    const rows = [
      makeRow({ id: 'p1', rank: 1, rating: 1900 }),
      makeRow({ id: 'p2', rank: 2, rating: 1850 }),
      makeRow({ id: 'p3', rank: 3, rating: 1800 }),
      makeRow({ id: 'p4', rank: 4, rating: 1740 }),
      makeRow({ id: 'p5', rank: 5, rating: 1700 }),
      makeRow({ id: 'p6', rank: 6, rating: 1660 }),
    ]

    // Top 1 has 9 shutdowns but is excluded; p4 & p5 tie on same match, higher rank p4 wins!
    const tiedPartnerStats = new Map([
      ['p1', { shutdowns: 9, maxStreakSnapped: 7, lastShutdownIndex: 10 }],
      ['p4', { shutdowns: 2, maxStreakSnapped: 4, lastShutdownIndex: 5 }],
      ['p5', { shutdowns: 2, maxStreakSnapped: 4, lastShutdownIndex: 5 }],
    ])
    const higherRankWins = resolveRankingHonors({
      rows,
      activeStreaks: new Map(),
      frostbiteStats: tiedPartnerStats,
      bettingChampion: { playerId: 'p4', consecutiveCount: 3, latestNetProfit: '20000', latestSeasonName: 'S2' },
    })
    expect(higherRankWins.frostbite).toEqual({
      playerId: 'p4',
      shutdowns: 2,
      maxStreakSnapped: 4,
      stage: 2,
    })
    expect(higherRankWins.byPlayerId.p1?.frostbite).toBeUndefined()
    expect(getExclusiveHonorTheme(higherRankWins.byPlayerId.p4!).crestClass).toBe('honor-crest-frost')
    expect(visibleBettingHonor(higherRankWins.byPlayerId.p4!)).toBeNull()

    // If p4 already holds Giant Slayer and ties with partner p5 on the exact same shutdown, p5 gets Frostbite!
    const spreadToPartner = resolveRankingHonors({
      rows,
      activeStreaks: new Map(),
      giantSlayerStats: new Map([['p4', { kills: 6, top1Kills: 2, lastKillIndex: 5 }]]),
      frostbiteStats: tiedPartnerStats,
    })
    expect(spreadToPartner.giantSlayer?.playerId).toBe('p4')
    expect(spreadToPartner.frostbite?.playerId).toBe('p5')

    // Bigger streak snapped beats same shutdown count
    const biggerStreakWins = resolveRankingHonors({
      rows,
      activeStreaks: new Map(),
      frostbiteStats: new Map([
        ['p4', { shutdowns: 2, maxStreakSnapped: 3, lastShutdownIndex: 8 }],
        ['p6', { shutdowns: 2, maxStreakSnapped: 6, lastShutdownIndex: 4 }],
      ]),
    })
    expect(biggerStreakWins.frostbite?.playerId).toBe('p6')
  })
})

describe('48-hour honor showcase override', () => {
  const rows = Array.from({ length: 10 }, (_, idx) =>
    makeRow({ id: `p${idx + 1}`, rank: idx + 1, rating: 2000 - idx * 40 }),
  )
  const baseHonors = resolveRankingHonors({
    rows,
    activeStreaks: new Map([['p8', 5], ['p2', 4], ['p3', 3]]),
  })

  it('assigns all 7 portrait/video honors to distinct random active players while keeping On Fire strictly on its real holder', () => {
    const active = applyHonorShowcase({
      honors: baseHonors,
      rows,
      leagueId: 'league-prod',
      now: HONOR_SHOWCASE_START_MS + 60_000,
    })

    const assignedIds = [
      active.top1?.playerId,
      active.top2?.playerId,
      active.top3?.playerId,
      active.giantSlayer?.playerId,
      active.frostbite?.playerId,
      active.betting?.playerId,
      active.executioner?.playerId,
    ]
    expect(assignedIds.every(Boolean)).toBe(true)
    expect(new Set(assignedIds).size).toBe(7)

    expect(active.streak).toEqual({ playerId: 'p8', count: 5, stage: 2 })
    const streakHolders = Object.entries(active.byPlayerId)
      .filter(([, entry]) => Boolean(entry.streak))
      .map(([id]) => id)
    expect(streakHolders.sort()).toEqual(['p2', 'p8'])

    // Deterministic across calls for the same league
    const repeated = applyHonorShowcase({
      honors: baseHonors,
      rows,
      leagueId: 'league-prod',
      now: HONOR_SHOWCASE_START_MS + 120_000,
    })
    expect(repeated).toEqual(active)
  })

  it('grants zero On Fire animations when nobody genuinely holds an active streak', () => {
    const noStreakBase = resolveRankingHonors({ rows, activeStreaks: new Map() })
    const active = applyHonorShowcase({
      honors: noStreakBase,
      rows,
      leagueId: 'league-prod',
      now: HONOR_SHOWCASE_START_MS + 1_000,
    })
    expect(active.streak).toBeNull()
    expect(Object.values(active.byPlayerId).some((entry) => Boolean(entry.streak))).toBe(false)
  })

  it('reverts automatically to real honors once the 48-hour window expires', () => {
    expect(HONOR_SHOWCASE_END_MS - HONOR_SHOWCASE_START_MS).toBe(48 * 60 * 60 * 1000)
    expect(
      applyHonorShowcase({
        honors: baseHonors,
        rows,
        leagueId: 'league-prod',
        now: HONOR_SHOWCASE_END_MS,
      }),
    ).toBe(baseHonors)
    expect(
      applyHonorShowcase({
        honors: baseHonors,
        rows,
        leagueId: 'league-prod',
        now: HONOR_SHOWCASE_START_MS - 1,
      }),
    ).toBe(baseHonors)
  })
})
