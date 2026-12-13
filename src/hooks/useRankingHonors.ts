import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useLeague } from '../context/LeagueContext'
import { fetchLeagueHonorData } from '../lib/rankingHonorsApi'
import { useBettingHonor } from './usePicklePoints'
import {
  computeGiantSlayerStats,
  computeRankedConsecutiveTop1,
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

    const rankedActive = rows.filter(
      (row) => row.status === 'active' && !row.provisional && row.rank !== null,
    )
    const top1Id = rankedActive.find((row) => row.rank === 1)?.id ?? null
    const top2Id = rankedActive.find((row) => row.rank === 2)?.id ?? null
    const top3Id = rankedActive.find((row) => row.rank === 3)?.id ?? null
    const giantIds = new Set<string>(
      [top1Id, top2Id, top3Id].filter((id): id is string => Boolean(id)),
    )

    let allowedMatchIds: Set<string> | undefined
    if (isRankedBoard) {
      const currentQuarter = rows[0]?.ranked?.q
      allowedMatchIds = new Set<string>()
      if (currentQuarter !== undefined) {
        for (const row of rows) {
          const pts = row.ranked?.points
          if (!pts) continue
          for (const [matchId, point] of Object.entries(pts)) {
            if (point.q === currentQuarter) allowedMatchIds.add(matchId)
          }
        }
      }
    }

    const giantSlayerStats = data
      ? computeGiantSlayerStats({
          completedMatchesChronological: data.completedMatchesChronological,
          giantIds,
          top1Id,
          allowedMatchIds,
        })
      : undefined

    return resolveRankingHonors({
      rows,
      consecutiveTop1,
      activeStreaks: data?.activeStreaks ?? new Map<string, number>(),
      bettingChampion: bettingChampion ?? null,
      giantSlayerStats,
    })
  }, [data, bettingChampion, rows])
}
