import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useLeague } from '../context/LeagueContext'
import { fetchLeagueHonorData } from '../lib/rankingHonorsApi'
import { useBettingHonor } from './usePicklePoints'
import {
  buildRatingPreTournamentTop3,
  computeGiantSlayerStats,
  computeRankedConsecutiveTop1,
  computeRankedPreTournamentTop3,
  EMPTY_RANKING_HONORS,
  resolveRankingHonors,
  type RankingHonors,
} from '../lib/rankingHonors'
import type { PlayerRankingRow } from '../types'

export function useRankingHonors(rows: readonly PlayerRankingRow[] | undefined): RankingHonors {
  const { league } = useLeague()
  const { data } = useQuery({
    queryKey: ['player-rankings', league.id, 'honors'],
    queryFn: () => fetchLeagueHonorData(league.id),
  })
  const { data: bettingChampion } = useBettingHonor()

  return useMemo(() => {
    if (!rows || rows.length === 0) return EMPTY_RANKING_HONORS
    if (!data && !bettingChampion) return EMPTY_RANKING_HONORS
    const isRankedBoard = Boolean(rows[0]?.ranked)
    const consecutiveTop1 = data
      ? isRankedBoard
        ? computeRankedConsecutiveTop1({
            rows,
            completedSeasonMatchesOldestFirst: data.completedSeasonMatchesOldestFirst,
          })
        : data.ratingConsecutiveTop1
      : null

    let giantSlayerStats
    if (data) {
      if (isRankedBoard) {
        const currentQuarter = rows[0]?.ranked?.q
        const completedSeasonIds = new Set(
          data.completedSeasonMatchesOldestFirst.map((season) => season.seasonId),
        )
        const allowedMatchIds = new Set<string>()
        if (currentQuarter !== undefined) {
          for (const row of rows) {
            const pts = row.ranked?.points
            if (!pts) continue
            for (const [matchId, point] of Object.entries(pts)) {
              if (point.q === currentQuarter) allowedMatchIds.add(matchId)
            }
          }
        }
        const giantsBySeasonId =
          currentQuarter !== undefined
            ? computeRankedPreTournamentTop3({
                rows,
                completedMatchesChronological: data.completedMatchesChronological,
                completedSeasonIds,
                currentQuarter,
              })
            : new Map<string, string[]>()

        giantSlayerStats = computeGiantSlayerStats({
          completedMatchesChronological: data.completedMatchesChronological,
          giantsBySeasonId,
          allowedMatchIds,
        })
      } else {
        const giantsBySeasonId = buildRatingPreTournamentTop3({
          completedMatchesChronological: data.completedMatchesChronological,
          tournamentPodiumSnapshots: data.tournamentPodiumSnapshots,
        })
        giantSlayerStats = computeGiantSlayerStats({
          completedMatchesChronological: data.completedMatchesChronological,
          giantsBySeasonId,
        })
      }
    }

    return resolveRankingHonors({
      rows,
      consecutiveTop1,
      activeStreaks: data?.activeStreaks ?? new Map<string, number>(),
      bettingChampion: bettingChampion ?? null,
      giantSlayerStats,
    })
  }, [data, bettingChampion, rows])
}
