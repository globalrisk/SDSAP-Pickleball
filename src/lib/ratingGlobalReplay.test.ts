import { describe, expect, it } from 'vitest'
import { buildGlobalReplay } from './globalReplay'
import { buildPreMatchRatings } from './historicalRatings'
import { replayRatings, type FinishedMatchForRatings } from './ratingReplay'

const pool = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(id => ({
  id, initial_rating: id === 'a' ? 1820 : 1500,
}))
const now = '2027-01-29T12:00:00Z'

function game(id: string, date: string | null, outside = false): FinishedMatchForRatings {
  return {
    id, season_id: outside ? 'second' : 'sdsap',
    season_starts_at: outside ? '2027-01-08' : '2027-01-01',
    result_recorded_at: date,
    winner_team_id: 'home', home_team_id: 'home', away_team_id: 'away',
    home_score: 11, away_score: 9,
    home_pool_player_ids: outside ? ['a', 'e'] : ['a', 'b'],
    away_pool_player_ids: outside ? ['f', 'g'] : ['c', 'd'],
    home_players: [], away_players: [],
  }
}

function local(finishedMatches: FinishedMatchForRatings[]) {
  return replayRatings({ pool, finishedMatches, recordedAt: now, asOf: now })
}

describe('global TrueSkill history', () => {
  const first = game('first', '2027-01-01')
  const last = game('last', now)

  it('agrees with the league baseline and does not mutate seeds or the local input order', () => {
    const input = [last, first]
    const reversedPool = [...pool].reverse()
    expect(buildGlobalReplay(reversedPool, input, now)).toEqual(local([first, last]))
    expect(input[0]).toBe(last)
    expect(reversedPool[0]?.id).toBe('g')
    expect(pool[0]?.initial_rating).toBe(1820)
  })

  it('interleaves overlapping seasons using legacy dates, time zones, microseconds and stable IDs', () => {
    const ordered = [
      first,
      game('legacy', null, true),
      game('z', '2027-01-14T18:00:00.123001Z', true),
      game('a', '2027-01-15T01:00:00.123002+07:00'),
      game('b', '2027-01-14T18:00:00.123002Z', true),
      last,
    ]
    expect(buildGlobalReplay(pool, [...ordered].reverse(), now)).toEqual(local(ordered))
  })

  it('replays a correction once at its original time, including later opponents', () => {
    const original = game('other', '2027-01-20', true)
    const correction = { ...original, winner_team_id: 'away', home_score: 9, away_score: 11 }
    const before = buildGlobalReplay(pool, [first, original, last], now)
    const after = buildGlobalReplay(pool, [first, last, correction], now)
    expect(after).toEqual(local([first, correction, last]))
    expect(after.playerRatings.find(p => p.id === 'c')?.rating)
      .not.toEqual(before.playerRatings.find(p => p.id === 'c')?.rating)
    expect(after.historyRows.filter(row => row.match_id === 'other')).toHaveLength(4)
    expect(buildGlobalReplay(pool, [first, last], now)).toEqual(local([first, last]))
  })

  it('tracks global weekly activity independently of four weeks away from SDSAP', () => {
    const league = local([first, last])
    const weekly = ['08', '15', '22'].map(day => game(day, '2027-01-' + day, true))
    const global = buildGlobalReplay(pool, [first, ...weekly, last], now)
    const afterFirst = league.historyRows.find(r => r.pool_player_id === 'a' && r.match_id === first.id)!
    const beforeLocal = buildPreMatchRatings(league.historyRows).get('last:a')!
    expect(beforeLocal.rd).toBeCloseTo(Math.sqrt(afterFirst.rating_deviation ** 2 + 3 * 25 ** 2))
    const beforeGlobal = buildPreMatchRatings(global.historyRows).get('last:a')!
    const afterWeekly = global.historyRows.find(r => r.pool_player_id === 'a' && r.match_id === '22')!
    expect(beforeGlobal.rd).toBe(afterWeekly.rating_deviation)
    expect(beforeGlobal.rd).toBeLessThan(beforeLocal.rd)
    expect(local([first, last])).toEqual(league)
  })

  it('rejects repeated seeds and duplicate matches instead of double counting', () => {
    expect(() => buildGlobalReplay([...pool, pool[0]!], [], now)).toThrow('Duplicate global rating seed')
    expect(() => buildGlobalReplay(pool, [first, first], now)).toThrow('Duplicate global match')
  })
})
