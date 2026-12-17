import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useLeague } from '../context/LeagueContext'
import { fetchLeagueHonorData } from '../lib/rankingHonorsApi'
import { useBettingHonor } from './usePicklePoints'
import {
  applyHonorShowcase,
  buildRatingPreTournamentTop3,
  countExecutionerWins,
  computeFrostbiteStats,
  computeGiantSlayerStats,
  computeRankedTournamentPodiums,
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
    const ranked = rows[0]?.ranked
    const currentQuarter = ranked?.q
    const tournamentPodiums = data && currentQuarter !== undefined
      ? computeRankedTournamentPodiums({
          rows,
          rankedSeason: currentQuarter,
          completedSeasonMatchesOldestFirst: data.completedSeasonMatchesOldestFirst,
        })
      : (data?.tournamentPodiumSnapshots ?? []).map((snapshot) => snapshot.topIds)
    let giantSlayerStats
    let frostbiteStats
    if (data) {
      if (currentQuarter !== undefined) {
        const completedSeasonIds = new Set(
          data.completedSeasonMatchesOldestFirst.map((season) => season.seasonId),
        )
        const allowedMatchIds = new Set<string>()
        for (const row of rows) {
          const points = row.ranked?.points
          if (!points) continue
          for (const [matchId, point] of Object.entries(points)) {
            if (point.q === currentQuarter) allowedMatchIds.add(matchId)
          }
        }
        const giantsBySeasonId = computeRankedPreTournamentTop3({
          rows,
          completedMatchesChronological: data.completedMatchesChronological,
          completedSeasonIds,
          currentQuarter,
        })

        giantSlayerStats = computeGiantSlayerStats({
          completedMatchesChronological: data.completedMatchesChronological,
          giantsBySeasonId,
          allowedMatchIds,
        })
        frostbiteStats = computeFrostbiteStats({
          completedMatchesChronological: data.completedMatchesChronological,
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
        const seasonMatchIds = new Set(
          data.currentSeasonId
            ? data.completedMatchesChronological
                .filter((match) => match.season_id === data.currentSeasonId)
                .map((match) => match.id)
            : [],
        )
        frostbiteStats = computeFrostbiteStats({
          completedMatchesChronological: data.completedMatchesChronological,
          allowedMatchIds: seasonMatchIds,
        })
      }
    }

    const executionerSeason = ranked
      ? ranked.periods?.find(period => period.number === ranked.q) ?? null
      : data?.currentSeasonId ?? null
    const resolved = resolveRankingHonors({
      rows,
      tournamentPodiums,
      activeStreaks: data?.activeStreaks ?? new Map<string, number>(),
      bettingChampion: bettingChampion ?? null,
      giantSlayerStats,
      frostbiteStats,
      executionerWins: data && countExecutionerWins(data.completedMatchesChronological, executionerSeason),
    })
    return applyHonorShowcase({ honors: resolved, rows, leagueId: league.id })
  }, [data, bettingChampion, rows, league.id])
}
