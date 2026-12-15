import { describe, expect, it } from 'vitest'
import type { MatchWithTeams, Season, TeamWithPlayers } from '../types'
import { rankAvailableMatches } from './matchRecommendation'
import { computeMixerStandings } from './mixerStandings'
import { toDoublesMatchPlayers } from './ratingReplay'
import { computeSeasonRecap } from './seasonRecap'

const season: Season = {
  id: 'season', name: 'Free Style', league_id: 'league', status: 'archived', format: 'mixer',
  starts_at: '2026-12-01', ends_at: null, created_at: '2026-12-01', live_court_count: 2,
}
const players = [...'ABCDEFGH'].map(id => ({
  id, pool_player_id: id, name: id, created_at: season.created_at, is_present: true, team_id: 'home',
}))
const teams: TeamWithPlayers[] = ['home', 'away'].map(id => ({
  id, name: id, color: '#000', created_at: season.created_at, season_id: season.id,
  players: id === 'home' ? players : [],
}))

function game(sequence: number, lineup: string, home = 11, away = 7): MatchWithTeams {
  const homeIds = [...lineup.slice(0, 2)]
  const awayIds = [...lineup.slice(2)]
  const winner = home > away ? teams[0]! : teams[1]!
  return {
    id: String(sequence), home_team_id: 'home', away_team_id: 'away', season_id: season.id,
    round_number: Math.ceil(sequence / 2), mixer_sequence_number: sequence, created_at: season.created_at,
    home_score: home, away_score: away, winner_team_id: winner.id, winner,
    home_pool_player_ids: homeIds, away_pool_player_ids: awayIds,
    home_team: { ...teams[0]!, players: players.filter(p => homeIds.includes(p.id)) },
    away_team: { ...teams[1]!, players: players.filter(p => awayIds.includes(p.id)) },
    status: 'completed', live_status: 'available', live_court_number: null, result_recorded_at: season.created_at,
  }
}

function recap(matches: MatchWithTeams[]) {
  return computeSeasonRecap({
    season, teams, matches, nameById: new Map(players.map(p => [p.id, p.name])),
    ratingHistory: [{ pool_player_id: 'B', match_id: '1', sequence: 1, rating: 1520, rating_deviation: 100 }],
  })
}

describe('Free Style results', () => {
  it('ranks 4–1 ahead of 4–2, then compares per-game margins and points before rounding', () => {
    const results = [1, 2, 3, 4].map(i => game(i, 'ABCD'))
    results.push(game(5, 'ABCD', 4, 11), game(6, 'BEFG', 9, 11))
    const rows = computeMixerStandings(teams, results)
    expect(rows.find(p => p.name === 'A')!.rank).toBeLessThan(rows.find(p => p.name === 'B')!.rank!)
    const tie = computeMixerStandings(teams, [game(1, 'ABCD'), game(2, 'EFGH', 12, 8), game(3, 'EFGH', 12, 8)])
    expect(tie.slice(0, 4).map(row => row.name)).toEqual(['E', 'F', 'A', 'B'])
    const margin = computeMixerStandings(teams, [game(1, 'ABCD', 11, 0), game(2, 'EFGH', 12, 8)])
    expect(margin[0]?.name).toBe('A')
  })

  it('shares podium places, excludes forfeits and keeps idle players unranked', () => {
    const matches = [game(1, 'ABCD'), { ...game(2, 'EFGH'), status: 'forfeit' as const }]
    expect(computeMixerStandings(teams, matches).map(row => row.rank)).toEqual([1, 1, 3, 3, null, null, null, null])
    const result = recap(matches)
    expect(result.mixer?.podium.map(row => row.name)).toEqual(['A', 'B', 'C', 'D'])
    expect(result.mixer).toMatchObject({ bestPair: null, playerCount: 8, totalPoints: 18, completedCount: 1 })
    expect(result.mvp?.playerId).toBe('B')
    expect(result.mostImproved?.playerId).toBe('B')
    expect(result.champions).toEqual([])
  })

  it('uses actual pairs for awards, closest game and replay even after a substitution', () => {
    const match = game(2, 'BAEF', 11, 9)
    const result = recap([game(1, 'ABCD'), match])
    expect(result.mixer?.bestPair).toMatchObject({ names: 'A + B', wins: 2, losses: 0 })
    expect(result.mixer?.closestMatch).toEqual({ home: 'B + A', away: 'E + F', score: '11–9' })
    expect(toDoublesMatchPlayers({
      ...match, winner_team_id: 'home', season_starts_at: season.starts_at, home_players: players, away_players: [],
    })).toMatchObject({ winnerPoolIds: ['B', 'A'], loserPoolIds: ['E', 'F'] })
  })

  it('retains round order while skipping missing players and on-court conflicts', () => {
    const pending = (sequence: number, ids: string): MatchWithTeams => ({
      ...game(sequence, ids), status: 'scheduled', winner_team_id: null, winner: null, result_recorded_at: null,
    })
    const active = pending(1, 'ABCD')
    active.live_status = 'playing'
    const absent = pending(3, 'EFGH')
    absent.home_team.players = absent.home_team.players!.map(player => ({ ...player, is_present: false }))
    const queue = [pending(5, 'GHEF'), pending(4, 'AEFG'), active, absent, pending(2, 'EFGH')]
    expect(rankAvailableMatches(queue, []).map(match => match.id)).toEqual(['2', '5'])
  })
})
