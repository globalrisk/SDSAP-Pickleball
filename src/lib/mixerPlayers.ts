import type { MatchWithTeams } from '../types'
import type { MixerGame } from './mixer'

type Lineup = Pick<MixerGame, 'homePoolPlayerIds' | 'awayPoolPlayerIds'>

export function currentLineup(match: MatchWithTeams): Lineup {
  return {
    homePoolPlayerIds: match.home_pool_player_ids ?? match.home_team.players?.map(p => p.pool_player_id) ?? [],
    awayPoolPlayerIds: match.away_pool_player_ids ?? match.away_team.players?.map(p => p.pool_player_id) ?? [],
  }
}

export function mixerPlayers(roster: string[], games: Lineup[]) {
  const players = new Map<string, {
    id: string
    games: number
    teammates: Map<string, number>
    opponents: Map<string, number>
  }>()
  function player(id: string) {
    if (!players.has(id)) players.set(id, { id, games: 0, teammates: new Map(), opponents: new Map() })
    return players.get(id)!
  }
  roster.forEach(player)
  function count(group: Map<string, number>, id: string) {
    group.set(id, (group.get(id) ?? 0) + 1)
  }
  for (const { homePoolPlayerIds: home, awayPoolPlayerIds: away } of games) {
    for (const side of [home, away]) {
      for (const id of side) {
        const row = player(id)
        row.games++
        for (const other of side) if (other !== id) count(row.teammates, other)
        for (const other of side === home ? away : home) count(row.opponents, other)
      }
    }
  }
  return [...players.values()]
}

export function liveMixerPlayers(roster: string[], matches: MatchWithTeams[], includeScheduled = false) {
  return mixerPlayers(roster, matches
    .filter(m => m.status === 'completed' || (includeScheduled && m.status === 'scheduled'))
    .map(currentLineup))
}
