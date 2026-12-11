import type { LeagueSetupTeam } from './leagueApi'

export interface TeamDraft extends LeagueSetupTeam {
  key: string
}

export function reconcileLeagueTeamDrafts(
  teams: TeamDraft[],
  previousPlayerIds: string[],
  playerIds: string[],
  createTeam: (index: number) => TeamDraft,
): TeamDraft[] {
  const remaining = new Set(playerIds)
  if (previousPlayerIds.length === playerIds.length && previousPlayerIds.every(id => remaining.has(id))) {
    return teams
  }

  // Keep complete pairs first so a changed or incomplete pair cannot take their players.
  const retained = new Map<string, TeamDraft>()
  const incompleteTeams: TeamDraft[] = []
  for (const team of teams) {
    const [first, second] = team.poolPlayerIds
    if (first !== second && remaining.has(first) && remaining.has(second)) {
      retained.set(team.key, team)
      remaining.delete(first)
      remaining.delete(second)
    } else {
      incompleteTeams.push(team)
    }
  }

  const repairs = incompleteTeams.slice(0, remaining.size / 2).map(team => {
    const [first, second] = team.poolPlayerIds
    return {
      team,
      first: remaining.delete(first) ? first : '',
      second: remaining.delete(second) ? second : '',
    }
  })
  const unpaired = [...remaining].values()
  for (const { team, first, second } of repairs) {
    retained.set(team.key, {
      ...team,
      poolPlayerIds: [first || unpaired.next().value!, second || unpaired.next().value!],
    })
  }
  const next = teams.filter(team => retained.has(team.key)).map(team => retained.get(team.key)!)
  const names = new Set(next.map(team => team.name))
  let nextNumber = next.length
  for (const first of unpaired) {
    const second = unpaired.next().value!
    let team = createTeam(nextNumber++)
    while (names.has(team.name)) team = createTeam(nextNumber++)
    names.add(team.name)
    next.push({ ...team, poolPlayerIds: [first, second] })
  }
  return next
}
