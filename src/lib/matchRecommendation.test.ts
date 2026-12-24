import { describe, expect, it } from 'vitest'
import { liveMixerPlayers } from './mixerPlayers'
import { buildTournamentView } from './tournamentMode'
import { mixerRecommendations, rankAvailableMatches, recommendNextMatch } from './matchRecommendation'
import type { MatchLiveStatus, MatchStatus, MatchWithTeams, StandingRow, Team } from '../types'

function match(
  id: string,
  home: string,
  away: string,
  options: {
    status?: MatchStatus
    liveStatus?: MatchLiveStatus
    recordedAt?: string
    absentHome?: boolean
    round?: number
  } = {},
): MatchWithTeams {
  const team = (teamId: string, absent = false) => ({
    id: teamId,
    name: teamId,
    color: '#15803d',
    players: [
      { name: `${teamId}1`, pool_player_id: `${teamId}1`, is_present: !absent },
      { name: `${teamId}2`, pool_player_id: `${teamId}2`, is_present: true },
    ],
  })
  return {
    id,
    season_id: 'season',
    home_team_id: home,
    away_team_id: away,
    status: options.status ?? 'scheduled',
    live_status: options.liveStatus ?? 'available',
    live_court_number: options.liveStatus === 'playing' ? 1 : null,
    home_score: null,
    away_score: null,
    winner_team_id: options.status === 'completed' ? home : null,
    round_number: options.round ?? 1,
    home_pool_player_ids: null,
    away_pool_player_ids: null,
    result_recorded_at: options.recordedAt ?? null,
    created_at: '',
    home_team: team(home, options.absentHome),
    away_team: team(away),
    winner: null,
  }
}

function standing(teamId: string, played: number, points = 0, rank = 1): StandingRow {
  return {
    rank,
    team: { id: teamId, season_id: 'season', name: teamId, color: '', created_at: '' } as Team,
    playerNames: [],
    players: [],
    played,
    wins: points,
    losses: played - points,
    points,
  }
}

describe('recommendNextMatch', () => {
  it('reorders the full queue after a match is played out of round order', () => {
    const matches = [
      match('random', 'A', 'B', { status: 'completed', recordedAt: '2026-08-14T01:00:00Z', round: 5 }),
      match('old-round', 'A', 'C', { round: 1 }),
      match('fair-first', 'D', 'E', { round: 7 }),
      match('fair-second', 'C', 'F', { round: 2 }),
    ]

    expect(rankAvailableMatches(matches, [])?.map((item) => item.id)).toEqual([
      'fair-second', 'fair-first', 'old-round',
    ])
  })

  it('plans rest across the displayed queue instead of ranking each match in isolation', () => {
    const matches = [
      match('first', 'A', 'B', { round: 1 }),
      match('same-team', 'A', 'C', { round: 2 }),
      match('rested', 'C', 'D', { round: 3 }),
    ]

    expect(rankAvailableMatches(matches, []).map((item) => item.id)).toEqual([
      'first', 'rested', 'same-team',
    ])
  })

  it('plans the available order after an explicitly queued match', () => {
    const matches = [
      match('queued', 'A', 'B', { liveStatus: 'up_next', round: 5 }),
      match('same-team', 'A', 'C', { round: 1 }),
      match('rested', 'C', 'D', { round: 2 }),
    ]

    expect(rankAvailableMatches(matches, []).map((item) => item.id)).toEqual([
      'rested', 'same-team',
    ])
  })

  it('does not offer a team on court and accounts for its pending game', () => {
    const matches = [
      match('on-court', 'A', 'B', { liveStatus: 'playing' }),
      match('blocked', 'A', 'C', { round: 1 }),
      match('ready', 'C', 'D', { round: 2 }),
    ]

    expect(rankAvailableMatches(matches, []).map((item) => item.id)).toEqual(['ready'])
  })

  it('ignores a stale queued match that shares a team with Court 1', () => {
    const matches = [
      match('court-1', 'A', 'B', { liveStatus: 'playing' }),
      match('stale-queue', 'A', 'C', { liveStatus: 'up_next' }),
      match('court-2-first', 'C', 'D', { round: 1 }),
      match('court-2-later', 'E', 'F', { round: 2 }),
    ]

    expect(rankAvailableMatches(matches, [])[0]?.id).toBe('court-2-first')
  })

  it('prioritizes equal match counts before other preferences', () => {
    const matches = [
      match('played', 'A', 'B', { status: 'completed', recordedAt: '2026-08-14T01:00:00Z' }),
      match('uneven', 'A', 'B'),
      match('balanced', 'C', 'D'),
    ]

    expect(recommendNextMatch(matches, [
      standing('A', 1), standing('B', 1), standing('C', 0), standing('D', 0),
    ])?.id).toBe('balanced')
  })

  it('avoids teams that just played when fairness is equal', () => {
    const matches = [
      match('older', 'C', 'D', { status: 'completed', recordedAt: '2026-08-14T01:00:00Z' }),
      match('latest', 'A', 'B', { status: 'completed', recordedAt: '2026-08-14T02:00:00Z' }),
      match('less-rest', 'A', 'C'),
      match('more-rest', 'C', 'D'),
    ]

    expect(recommendNextMatch(matches, [])?.id).toBe('more-rest')
  })

  it('excludes unavailable players and avoids teams already on court', () => {
    const matches = [
      match('playing', 'A', 'B', { liveStatus: 'playing' }),
      match('shares-court', 'A', 'C'),
      match('absent', 'D', 'E', { absentHome: true }),
      match('eligible', 'D', 'F'),
    ]

    expect(recommendNextMatch(matches, [])?.id).toBe('eligible')
  })

  it('returns no recommendation when every ready match uses a team on court', () => {
    const matches = [
      match('playing', 'A', 'B', { liveStatus: 'playing' }),
      match('shares-home', 'A', 'C'),
      match('shares-away', 'D', 'B'),
    ]

    expect(recommendNextMatch(matches, [])).toBeNull()
  })
})

describe('Free Style courts and player counts', () => {
  function fixture(sequence: number, ids: string, options: Parameters<typeof match>[3] = {}) {
    return {
      ...match(String(sequence), ids.slice(0, 2), ids.slice(2), options),
      mixer_sequence_number: sequence,
      home_pool_player_ids: [...ids.slice(0, 2)],
      away_pool_player_ids: [...ids.slice(2)],
    }
  }

  it('skips a blocking match to fill both courts and honors a manual queue', () => {
    const first = fixture(1, 'abcd')
    const left = fixture(2, 'abef', { round: 2 })
    const right = fixture(3, 'cdgh', { round: 3 })
    const view = () => buildTournamentView([first, left, right])
    expect(mixerRecommendations(view(), 2)).toEqual([left, right])
    first.live_status = 'up_next'
    expect(mixerRecommendations(view(), 2)).toEqual([first])
    first.live_status = 'playing'
    expect(mixerRecommendations(view(), 2)).toEqual([])
    first.status = 'completed'
    expect(mixerRecommendations(view(), 2)).toEqual([left, right])
  })

  it('prioritizes new encounters and excludes absent players', () => {
    const played = fixture(1, 'abcd', { status: 'completed' })
    const repeat = fixture(2, 'abcd')
    const fresh = fixture(3, 'aefg')
    const absent = fixture(4, 'ijkl', { absentHome: true })
    expect(mixerRecommendations(buildTournamentView([played, repeat, fresh, absent]), 2)).toEqual([fresh])
  })

  it('uses skill balance and then sequence as tie-breakers', () => {
    const uneven = fixture(1, 'abcd')
    const even = fixture(2, 'abef')
    const later = fixture(3, 'abgh')
    for (const game of [uneven, even, later]) {
      for (const player of game.home_team.players!) player.rating = 1500
      for (const player of game.away_team.players!) player.rating = game === uneven ? 1100 : 1500
    }
    expect(mixerRecommendations(buildTournamentView([later, even, uneven]), 1)).toEqual([even])
  })

  it('counts current lineups by ID, skips forfeits and includes restored games only in the full schedule', () => {
    const games = ['abcd', 'aecd', 'afcg'].map((ids, i) => fixture(i, ids, { status: 'completed' }))
    const restored = fixture(4, 'ahij', { status: 'cancelled' })
    games.push(restored, fixture(5, 'ajkl', { status: 'forfeit' }))
    const row = (full: boolean) => liveMixerPlayers(['a'], games, full)[0]!
    expect(row(true).games).toBe(3)
    expect(row(false).opponents.get('c')).toBe(3)
    expect(row(false).opponents.size).toBe(3)
    expect(row(false).teammates.size).toBe(3)
    restored.status = 'scheduled'
    expect(row(false).games).toBe(3)
    expect(row(true).games).toBe(4)
    restored.home_pool_player_ids = ['a', 'b']
    expect(row(true).teammates.get('b')).toBe(2)
  })
})
