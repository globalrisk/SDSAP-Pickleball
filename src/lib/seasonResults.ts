import type { MatchStatus } from '../types'

export function summarizeSeasonResults(matches: readonly { status: MatchStatus }[]) {
  let completed = 0
  let cancelled = 0
  for (const { status } of matches) {
    if (status === 'completed' || status === 'forfeit') completed += 1
    if (status === 'cancelled') cancelled += 1
  }
  return { completed, cancelled, total: matches.length - cancelled }
}
