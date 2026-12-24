export function matchFilters(params: URLSearchParams, saved: string, mine?: string) {
  const explicit = ['scope', 'team', 'player', 'status', 'match', 'betMatch', 'betting'].some((key) => params.has(key))
  const source = explicit ? params : new URLSearchParams(saved)
  const lookup = source.get('player')
  const scope =
    source.get('scope') ??
    (lookup || ['team', 'match', 'betMatch', 'betting'].some((key) => source.has(key)) ? 'all' : 'mine')
  const status = source.get('status')
  return {
    scope: scope === 'mine' && mine && !lookup ? 'mine' : 'all',
    player: lookup ?? '',
    team: source.get('team') || 'all',
    status: status === 'upcoming' || status === 'results' ? status : 'all',
  }
}

export function filterQuery(current: URLSearchParams, filters: Record<string, string>) {
  const next = new URLSearchParams(current)
  next.delete('match')
  for (const [key, value] of Object.entries(filters)) {
    if (value && !(key === 'team' && value === 'all')) next.set(key, value)
    else next.delete(key)
  }
  return next
}
