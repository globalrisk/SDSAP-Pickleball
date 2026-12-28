import { useQuery } from '@tanstack/react-query'
import { fetchAssignedPoolPlayerIds, fetchPlayerPool } from '../lib/api'
import { useSeason } from '../context/SeasonContext'
import { useLeague } from '../context/LeagueContext'

export function usePlayerPool(purpose: 'league' | 'balancing' = 'league') {
  const { league } = useLeague()
  return useQuery({
    queryKey: ['player-pool', league.id, purpose],
    queryFn: () => fetchPlayerPool(league.id, purpose),
  })
}

export function useAssignedPoolPlayerIds() {
  const { selectedSeason } = useSeason()
  const seasonId = selectedSeason?.id

  return useQuery({
    queryKey: ['assigned-pool-players', seasonId],
    queryFn: () => fetchAssignedPoolPlayerIds(seasonId!),
    enabled: !!seasonId,
  })
}
