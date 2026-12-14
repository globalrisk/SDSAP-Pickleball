import { fetchSeasons } from './api'
import { fetchAllPages } from './pagination'
import {
  computeActiveWinStreaks,
  computeTournamentPodiumSnapshots,
  type CompletedSeasonMatches,
  type TournamentHistoryRow,
  type TournamentPodiumSnapshot,
} from './rankingHonors'
import { fetchCompletedMatchesForRatings } from './ratingRepository'
import type { FinishedMatchForRatings } from './ratingReplay'
import { supabase } from './supabase'

export interface LeagueHonorData {
  tournamentPodiumSnapshots: TournamentPodiumSnapshot[]
  completedSeasonMatchesOldestFirst: CompletedSeasonMatches[]
  activeStreaks: Map<string, number>
  completedMatchesChronological: FinishedMatchForRatings[]
  currentSeasonId: string | null
}

export async function fetchLeagueHonorData(leagueId: string): Promise<LeagueHonorData> {
  const [seasons, completedMatches, scheduledResult] = await Promise.all([
    fetchSeasons(leagueId),
    fetchCompletedMatchesForRatings(supabase, leagueId),
    fetchAllPages((from, to) =>
      supabase
        .from('matches')
        .select('season_id, seasons!inner(league_id)')
        .eq('seasons.league_id', leagueId)
        .eq('status', 'scheduled')
        .order('id')
        .range(from, to),
    ),
  ])

  if (scheduledResult.error) throw scheduledResult.error

  const activeStreaks = computeActiveWinStreaks(completedMatches)
  const matchIdsBySeason = new Map<string, string[]>()
  for (const match of completedMatches) {
    const list = matchIdsBySeason.get(match.season_id) ?? []
    list.push(match.id)
    matchIdsBySeason.set(match.season_id, list)
  }
  const openSeasonIds = new Set((scheduledResult.data ?? []).map((row) => row.season_id))

  const orderedSeasons = seasons
    .slice()
    .sort((a, b) => {
      const startDiff = a.starts_at.localeCompare(b.starts_at)
      if (startDiff !== 0) return startDiff
      const createdDiff = a.created_at.localeCompare(b.created_at)
      if (createdDiff !== 0) return createdDiff
      return a.id.localeCompare(b.id)
    })
  const activeSeasons = orderedSeasons.filter((season) => season.status === 'active')
  const currentSeasonId =
    activeSeasons.at(-1)?.id ??
    orderedSeasons.filter((season) => matchIdsBySeason.has(season.id)).at(-1)?.id ??
    null

  const completedSeasonsOldestFirst = orderedSeasons.filter(
    (season) =>
      matchIdsBySeason.has(season.id) &&
      (season.status === 'archived' || !openSeasonIds.has(season.id)),
  )

  const completedSeasonMatchesOldestFirst: CompletedSeasonMatches[] = completedSeasonsOldestFirst.map(
    (season) => ({
      seasonId: season.id,
      matchIds: matchIdsBySeason.get(season.id) ?? [],
    }),
  )

  if (completedSeasonsOldestFirst.length === 0) {
    return {
      tournamentPodiumSnapshots: [],
      completedSeasonMatchesOldestFirst: [],
      activeStreaks,
      completedMatchesChronological: completedMatches,
      currentSeasonId,
    }
  }

  const [historyResult, poolNamesResult] = await Promise.all([
    fetchAllPages((from, to) =>
      supabase
        .from('rating_history')
        .select('pool_player_id, match_id, rating, sequence')
        .eq('league_id', leagueId)
        .order('sequence')
        .order('id')
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      supabase
        .from('league_players')
        .select('pool_player_id, player_pool!inner(name)')
        .eq('league_id', leagueId)
        .order('pool_player_id')
        .range(from, to),
    ),
  ])
  if (historyResult.error) throw historyResult.error
  if (poolNamesResult.error) throw poolNamesResult.error

  const matchSeasonById = new Map(completedMatches.map((m) => [m.id, m.season_id]))
  const playerNamesById = new Map<string, string>()
  for (const row of poolNamesResult.data ?? []) {
    const identity = Array.isArray(row.player_pool) ? row.player_pool[0] : row.player_pool
    if (identity?.name) playerNamesById.set(row.pool_player_id, identity.name)
  }

  const snapshots = computeTournamentPodiumSnapshots({
    completedSeasonIdsOldestFirst: completedSeasonsOldestFirst.map((s) => s.id),
    matchSeasonById,
    ratingHistoryChronological: (historyResult.data ?? []) as TournamentHistoryRow[],
    playerNamesById,
  })

  return {
    tournamentPodiumSnapshots: snapshots,
    completedSeasonMatchesOldestFirst,
    activeStreaks,
    completedMatchesChronological: completedMatches,
    currentSeasonId,
  }
}
