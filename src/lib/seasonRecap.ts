import { calculateMatchProbability } from './matchProbability'
import { resolveMatchLineups, scoreLabelForMatch } from './playerMatches'
import { roundRating, TRUESKILL_DEFAULTS } from './ratings'
import { buildPreMatchRatings } from './historicalRatings'
import { computeStandings } from './standings'
import { computeMixerStandings } from './mixerStandings'
import type {
  MatchWithTeams,
  Season,
  SeasonRecap,
  SeasonRecapPlayerAward,
  SeasonRecapTeamAward,
  SeasonRecapUpset,
  TeamWithPlayers,
} from '../types'

export interface RatingHistoryRow {
  pool_player_id: string
  match_id: string | null
  rating: number
  rating_deviation: number
  sequence: number
}

export interface SeasonRecapInput {
  season: Season
  teams: TeamWithPlayers[]
  matches: MatchWithTeams[]
  ratingHistory: RatingHistoryRow[]
  nameById: Map<string, string>
  /** Default RD when no pre-match history exists */
  defaultRd?: number
}

const MIN_IMPROVED_MATCHES = 3
const MIN_PARTNERSHIP_MATCHES = 3
const DEFAULT_RD = TRUESKILL_DEFAULTS.rd

function toTeamAward(
  row: ReturnType<typeof computeStandings>[number],
): SeasonRecapTeamAward {
  return {
    teamId: row.team.id,
    teamName: row.team.name,
    color: row.team.color,
    rank: row.rank,
    wins: row.wins,
    losses: row.losses,
    points: row.points,
    playerNames: row.playerNames,
    players: row.players,
  }
}

function percentileRanks(values: number[]): Map<number, number> {
  const sorted = [...values].sort((a, b) => a - b)
  const map = new Map<number, number>()
  if (sorted.length === 0) return map
  if (sorted.length === 1) {
    map.set(sorted[0]!, 1)
    return map
  }
  for (let i = 0; i < sorted.length; i++) {
    const value = sorted[i]!
    // Keep max percentile if duplicates
    map.set(value, i / (sorted.length - 1))
  }
  return map
}

function seasonRatingDelta(
  playerId: string,
  seasonMatches: MatchWithTeams[],
  ratingHistory: RatingHistoryRow[],
): { delta: number; played: number; start: number; end: number } | null {
  const completed = seasonMatches
    .filter((match) => match.status === 'completed')
    .sort((a, b) => {
      const dateDiff = (a.result_recorded_at ?? '').localeCompare(b.result_recorded_at ?? '')
      if (dateDiff !== 0) return dateDiff
      return a.id.localeCompare(b.id)
    })

  const playerMatchIds: string[] = []
  for (const match of completed) {
    const { homeIds, awayIds } = resolveMatchLineups(match)
    if (homeIds.includes(playerId) || awayIds.includes(playerId)) {
      playerMatchIds.push(match.id)
    }
  }
  if (playerMatchIds.length === 0) return null

  const history = ratingHistory
    .filter((row) => row.pool_player_id === playerId)
    .sort((a, b) => a.sequence - b.sequence)

  const firstMatchId = playerMatchIds[0]!
  const lastMatchId = playerMatchIds[playerMatchIds.length - 1]!

  const firstPost = history.find((row) => row.match_id === firstMatchId)
  const lastPost = [...history].reverse().find((row) => row.match_id === lastMatchId)

  let startRating = 1500
  if (firstPost) {
    const before = [...history].reverse().find((row) => row.sequence < firstPost.sequence)
    startRating = before?.rating ?? history.find((row) => row.match_id == null)?.rating ?? 1500
  } else {
    startRating = history.find((row) => row.match_id == null)?.rating ?? 1500
  }

  const endRating = lastPost?.rating ?? startRating

  return {
    delta: endRating - startRating,
    played: playerMatchIds.length,
    start: startRating,
    end: endRating,
  }
}

function playerSeasonWins(
  playerId: string,
  matches: MatchWithTeams[],
): { wins: number; played: number } {
  let wins = 0
  let played = 0
  for (const match of matches) {
    if (match.status !== 'completed' || !match.winner_team_id) continue
    const { homeIds, awayIds } = resolveMatchLineups(match)
    const onHome = homeIds.includes(playerId)
    const onAway = awayIds.includes(playerId)
    if (!onHome && !onAway) continue
    played += 1
    const won =
      (onHome && match.winner_team_id === match.home_team_id) ||
      (!onHome && match.winner_team_id === match.away_team_id)
    if (won) wins += 1
  }
  return { wins, played }
}

function mixerHighlights(
  teams: TeamWithPlayers[],
  completed: MatchWithTeams[],
  names: Map<string, string>,
): NonNullable<SeasonRecap['mixer']> {
  const rows = computeMixerStandings(teams, completed)
  const pairs = new Map<string, { names: string; wins: number; losses: number }>()
  const pairName = (ids: string[]) => ids.map(id => names.get(id) ?? '?').join(' + ')
  let closestMatch: NonNullable<SeasonRecap['mixer']>['closestMatch'] = null
  let smallestMargin = Infinity
  let totalPoints = 0
  for (const match of completed) {
    if (match.home_score == null || match.away_score == null || !match.winner_team_id) continue
    const { homeIds, awayIds } = resolveMatchLineups(match)
    totalPoints += match.home_score + match.away_score
    const margin = Math.abs(match.home_score - match.away_score)
    if (margin < smallestMargin) {
      smallestMargin = margin
      closestMatch = {
        home: pairName(homeIds), away: pairName(awayIds),
        score: `${match.home_score}–${match.away_score}`,
      }
    }
    for (const [ids, side] of [[homeIds, match.home_team_id], [awayIds, match.away_team_id]] as const) {
      const key = [...ids].sort().join(':')
      const pair = pairs.get(key) ?? { names: pairName(ids), wins: 0, losses: 0 }
      if (side === match.winner_team_id) pair.wins++
      else pair.losses++
      pairs.set(key, pair)
    }
  }
  const bestPair = [...pairs.values()]
    .filter(pair => pair.wins + pair.losses >= 2)
    .sort((a, b) => b.wins * a.losses - a.wins * b.losses || b.wins - a.wins || a.names.localeCompare(b.names))[0] ?? null
  return {
    podium: rows.filter(row => row.rank != null && row.rank <= 3),
    playerCount: rows.length, completedCount: completed.length, totalPoints, closestMatch, bestPair,
  }
}

export function computeSeasonRecap(input: SeasonRecapInput): SeasonRecap {
  const { season, teams, matches, ratingHistory, nameById } = input
  const defaultRd = input.defaultRd ?? DEFAULT_RD

  const finishedForStandings = matches.filter(
    (match) => match.status === 'completed' || match.status === 'forfeit',
  )
  const completed = matches.filter((match) => match.status === 'completed')
  const scheduledLeft = matches.filter((match) => match.status === 'scheduled').length
  const isPartial = season.status === 'archived' && scheduledLeft > 0

  const mixer = season.format === 'mixer' ? mixerHighlights(teams, completed, nameById) : undefined
  const standings = mixer ? [] : computeStandings(teams, finishedForStandings, season.format)
  const champions = standings.filter((row) => row.rank === 1).map(toTeamAward)
  const runnersUp = standings.filter((row) => row.rank === 2).map(toTeamAward)
  const championPlayerIds = new Set(
    champions.flatMap((team) => team.players.map((player) => player.poolPlayerId)),
  )
  for (const row of mixer?.podium ?? []) {
    if (row.rank === 1) championPlayerIds.add(row.playerId)
  }

  // Biggest upset (historical pre-match ratings)
  const preMatch = buildPreMatchRatings(ratingHistory, new Map(), {
    rating: TRUESKILL_DEFAULTS.rating,
    rd: defaultRd,
  })
  let biggestUpset: SeasonRecapUpset | null = null

  for (const match of mixer ? [] : completed) {
    if (!match.winner_team_id) continue
    const { homeIds, awayIds } = resolveMatchLineups(match)
    if (homeIds.length === 0 || awayIds.length === 0) continue

    const homePlayers = homeIds.map((id) => {
      const skill = preMatch.get(`${match.id}:${id}`)
      return {
        rating: skill?.rating ?? 1500,
        ratingDeviation: skill?.rd ?? defaultRd,
      }
    })
    const awayPlayers = awayIds.map((id) => {
      const skill = preMatch.get(`${match.id}:${id}`)
      return {
        rating: skill?.rating ?? 1500,
        ratingDeviation: skill?.rd ?? defaultRd,
      }
    })

    const probability = calculateMatchProbability(
      { players: homePlayers },
      { players: awayPlayers },
    )
    if (!probability) continue

    const homeWon = match.winner_team_id === match.home_team_id
    const winnerPercent = Math.round((homeWon ? probability.home : probability.away) * 100)
    const winnerTeamName = homeWon ? match.home_team.name : match.away_team.name
    const loserTeamName = homeWon ? match.away_team.name : match.home_team.name

    if (!biggestUpset || winnerPercent < biggestUpset.winnerPercent) {
      biggestUpset = {
        matchId: match.id,
        winnerTeamName,
        loserTeamName,
        scoreLabel: scoreLabelForMatch(match),
        winnerPercent,
        resultRecordedAt: match.result_recorded_at,
      }
    }
  }

  // Most improved
  const rosterIds = new Set(
    teams.flatMap((team) => team.players.map((player) => player.pool_player_id)),
  )
  let mostImproved: SeasonRecapPlayerAward | null = null
  let bestDelta = -Infinity

  for (const playerId of rosterIds) {
    const deltaInfo = seasonRatingDelta(playerId, matches, ratingHistory)
    if (!deltaInfo || (!mixer && deltaInfo.played < MIN_IMPROVED_MATCHES)) continue
    const winsInfo = playerSeasonWins(playerId, matches)
    if (
      deltaInfo.delta > bestDelta ||
      (deltaInfo.delta === bestDelta &&
        mostImproved &&
        winsInfo.wins > Number(mostImproved.detailParams.wins ?? 0))
    ) {
      bestDelta = deltaInfo.delta
      mostImproved = {
        playerId,
        playerName: nameById.get(playerId) ?? '?',
        detailParams: {
          delta: roundRating(deltaInfo.delta) > 0
            ? `+${roundRating(deltaInfo.delta)}`
            : String(roundRating(deltaInfo.delta)),
          played: deltaInfo.played,
          wins: winsInfo.wins,
        },
      }
    }
  }

  // Best partnership (team win rate)
  let bestPartnership: SeasonRecapTeamAward | null = null
  for (const row of season.format === 'team_duel' ? [] : standings) {
    if (row.played < MIN_PARTNERSHIP_MATCHES) continue
    const winRate = row.wins / row.played
    const currentRate = bestPartnership
      ? bestPartnership.wins / Math.max(bestPartnership.wins + bestPartnership.losses, 1)
      : -1
    if (
      !bestPartnership ||
      winRate > currentRate ||
      (winRate === currentRate && row.wins > bestPartnership.wins) ||
      (winRate === currentRate &&
        row.wins === bestPartnership.wins &&
        row.rank < bestPartnership.rank)
    ) {
      bestPartnership = toTeamAward(row)
    }
  }

  // MVP: 50% win-rate percentile, 30% rating-gain percentile, 20% champion bonus
  const candidates: {
    playerId: string
    wins: number
    played: number
    winRate: number
    delta: number
    onChampion: boolean
  }[] = []

  for (const playerId of rosterIds) {
    const winsInfo = playerSeasonWins(playerId, matches)
    if (winsInfo.played < 1) continue
    const deltaInfo = seasonRatingDelta(playerId, matches, ratingHistory)
    candidates.push({
      playerId,
      wins: winsInfo.wins,
      played: winsInfo.played,
      winRate: winsInfo.wins / winsInfo.played,
      delta: deltaInfo?.delta ?? 0,
      onChampion: championPlayerIds.has(playerId),
    })
  }

  const winRatePct = percentileRanks(candidates.map((row) => row.winRate))
  const deltaPct = percentileRanks(candidates.map((row) => row.delta))

  let mvp: SeasonRecapPlayerAward | null = null
  let bestScore = -Infinity

  for (const row of candidates) {
    const score =
      0.5 * (winRatePct.get(row.winRate) ?? 0) +
      0.3 * (deltaPct.get(row.delta) ?? 0) +
      0.2 * (row.onChampion ? 1 : 0)

    if (score > bestScore || (score === bestScore && row.wins > Number(mvp?.detailParams.wins ?? 0))) {
      bestScore = score
      mvp = {
        playerId: row.playerId,
        playerName: nameById.get(row.playerId) ?? '?',
        detailParams: {
          wins: row.wins,
          played: row.played,
          winRate: Math.round(row.winRate * 100),
          delta:
            roundRating(row.delta) > 0
              ? `+${roundRating(row.delta)}`
              : String(roundRating(row.delta)),
          championBonus: row.onChampion ? 1 : 0,
        },
      }
    }
  }

  return {
    mixer,
    seasonId: season.id,
    seasonName: season.name,
    isPartial,
    champions,
    runnersUp,
    biggestUpset,
    mostImproved,
    bestPartnership,
    format: season.format,
    mvp,
  }
}
