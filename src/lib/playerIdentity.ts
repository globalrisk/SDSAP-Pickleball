interface PlayerIdentity {
  id: string
  name: string
  leagueNames?: string[]
}

function normalizeName(name: string) {
  return name.trim().replace(/\s+/g, ' ').normalize('NFC').toLowerCase()
}

export function findPlayersWithName<T extends PlayerIdentity>(players: readonly T[], name: string): T[] {
  const normalized = normalizeName(name)
  return normalized ? players.filter(player => normalizeName(player.name) === normalized) : []
}

export function playerIdentityLabels(players: readonly PlayerIdentity[]) {
  const groups = new Map<string, PlayerIdentity[]>()
  for (const player of players) {
    const name = normalizeName(player.name)
    const group = groups.get(name) ?? []
    group.push(player)
    groups.set(name, group)
  }

  return new Map(players.map(player => {
    const group = groups.get(normalizeName(player.name))!
    if (group.length === 1) return [player.id, player.name]
    let length = 8
    while (group.some(other => other.id !== player.id && other.id.slice(0, length) === player.id.slice(0, length))) {
      length += 1
    }
    const league = player.leagueNames?.length ? ` · ${player.leagueNames.join(', ')}` : ''
    return [player.id, `${player.name} (#${player.id.slice(0, length)})${league}`]
  }))
}
