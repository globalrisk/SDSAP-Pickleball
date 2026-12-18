import type { RatingHistoryPoint } from '../types'
import { division, getRankProgress, hasRank, PLACEMENTS, type Ranked } from './ranked'

export function getRankedPlacementMatches(history: readonly RatingHistoryPoint[]): Set<string> {
  const countBySeason = new Map<number, number>()
  const placements = new Set<string>()
  for (const { matchId, rankedQuarter, legacy } of history.toSorted((a, b) => a.sequence - b.sequence || a.id.localeCompare(b.id))) {
    if (!matchId || rankedQuarter == null || legacy) continue
    const count = (countBySeason.get(rankedQuarter) ?? 0) + 1
    countBySeason.set(rankedQuarter, count)
    if (count <= PLACEMENTS) placements.add(matchId)
  }
  return placements
}

export function getRankedMatchResult(ranked: Ranked | undefined, matchId: string, lang?: string, isPlacement = false) {
  const point = ranked?.points[matchId]
  if (!ranked || !point || (point.q === ranked.q && !hasRank(ranked))) return null

  const previousScore = point.rp - point.delta
  if (!Number.isFinite(point.rp) || !Number.isFinite(previousScore)) return null

  const before = division(previousScore, lang)
  const after = division(point.rp, lang)
  // Use the same rounded scores as the rank meter so the shown change matches its movement.
  const change = after.rp - before.rp
  return {
    change,
    rankAfter: after.label,
    progress: getRankProgress(point.rp, lang),
    promoted: !isPlacement && change > 0 && before.label !== after.label,
  }
}
