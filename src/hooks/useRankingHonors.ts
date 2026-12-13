import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useLeague } from '../context/LeagueContext'
import { fetchLeagueHonorData } from '../lib/rankingHonorsApi'
import { useBettingHonor } from './usePicklePoints'
import {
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

    return resolveRankingHonors({
      rows,
      consecutiveTop1,
      activeStreaks: data?.activeStreaks ?? new Map<string, number>(),
      bettingChampion: bettingChampion ?? null,
    })
  }, [data, bettingChampion, rows])
}
