import type { MatchWithTeams, TeamWithPlayers } from '../types'
import { resolveMatchLineups } from './playerMatches'

export interface MixerStanding {
  playerId: string
  name: string
  played: number
  wins: number
  pointsFor: number
  difference: number
  rank: number | null
}

// Compare fractions before rounding for display. Unplayed rows always come last.
function compareRecords(a: MixerStanding, b: MixerStanding) {
  if (!a.played || !b.played) return b.played - a.played
  return b.wins * a.played - a.wins * b.played ||
    b.difference * a.played - a.difference * b.played ||
    b.pointsFor * a.played - a.pointsFor * b.played
}

export function computeMixerStandings(teams: TeamWithPlayers[], matches: MatchWithTeams[]): MixerStanding[] {
  const players = new Map<string, MixerStanding>()
  for (const team of teams) {
    for (const player of team.players) {
      players.set(player.pool_player_id, {
        playerId: player.pool_player_id, name: player.name,
        played: 0, wins: 0, pointsFor: 0, difference: 0, rank: null,
      })
    }
  }

  function record(ids: string[], won: boolean, scored: number, conceded: number) {
    for (const id of ids) {
      const player = players.get(id)
      if (!player) continue
      player.played++
      if (won) player.wins++
      player.pointsFor += scored
      player.difference += scored - conceded
    }
  }

  for (const match of matches) {
    if (match.status !== 'completed' || !match.winner_team_id || match.home_score == null || match.away_score == null) continue
    const { homeIds, awayIds } = resolveMatchLineups(match)
    record(homeIds, match.winner_team_id === match.home_team_id, match.home_score, match.away_score)
    record(awayIds, match.winner_team_id === match.away_team_id, match.away_score, match.home_score)
  }

  const rows = [...players.values()].sort((a, b) => compareRecords(a, b) || a.name.localeCompare(b.name))
  rows.forEach((row, index) => {
    if (!row.played) return
    const previous = rows[index - 1]
    row.rank = previous && compareRecords(previous, row) === 0 ? previous.rank : index + 1
  })
  return rows
}
