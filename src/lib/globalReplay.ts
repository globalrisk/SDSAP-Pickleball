import { ratingActivityDate } from './ratingInactivity.ts'
import {
  replayRatings,
  type FinishedMatchForRatings,
  type RatingReplacement,
  type ReplayPoolPlayer,
} from './ratingReplay.ts'

// PostgreSQL timestamps can differ below Date.parse's millisecond precision.
function activityMicros(match: FinishedMatchForRatings): number {
  const date = ratingActivityDate(match)
  if (!date) return Number.NEGATIVE_INFINITY
  const remainder = date.match(/\.\d{3}(\d{1,3})/)?.[1]
  return Date.parse(date) * 1000 + Number(remainder?.padEnd(3, '0') ?? 0)
}

/** Use one original seed per identity and only completed, rated matches.
 * Overlapping leagues must interleave by result time rather than season start.
 * A correction replaces its original match before this replay.
 */
export function buildGlobalReplay(
  pool: ReplayPoolPlayer[],
  matches: FinishedMatchForRatings[],
  recordedAt: string,
): RatingReplacement {
  if (new Set(pool.map(p => p.id)).size !== pool.length) throw new Error('Duplicate global rating seed')
  if (new Set(matches.map(m => m.id)).size !== matches.length) throw new Error('Duplicate global match')

  const finishedMatches = matches
    .map(match => ({ match, time: activityMicros(match) }))
    .sort((a, b) => a.time - b.time || a.match.id.localeCompare(b.match.id))
    .map(({ match }) => match)

  return replayRatings({
    pool: [...pool].sort((a, b) => a.id.localeCompare(b.id)),
    finishedMatches,
    recordedAt,
    asOf: recordedAt,
  })
}
