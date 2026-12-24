import { useQuery } from '@tanstack/react-query'
import { useSeason } from '../context/SeasonContext'
import { usePlayerPool } from './usePlayerPool'
import { fetchSeasonRosterIds, seasonRosterQueryKey } from '../lib/seasonRosterApi'
import { useLeague } from '../context/LeagueContext'
import { usePlayerPreference } from './usePlayerPreference'
import type { NamedPoolPlayer } from '../lib/playerMatches'

const selections = new Map<string, string>()

export function personalId(session?: string, linked?: string | null, saved?: string | null) {
  return session || linked || saved || null
}

export function usePersonalPlayer(players: NamedPoolPlayer[], linked?: string | null) {
  const { league } = useLeague()
  const preference = usePlayerPreference()
  const { selectedSeason } = useSeason()
  const pool = usePlayerPool()
  const seasonId = selectedSeason?.id
  const roster = useQuery({
    queryKey: seasonRosterQueryKey(seasonId),
    queryFn: () => fetchSeasonRosterIds(seasonId!),
    enabled: !!seasonId,
  })
  // Historical lineups remain valid even after a roster change. Roster members
  // can select themselves on Home before their first fixture is assigned.
  const participants = new Set(players.map(p => p.id))
  const rosterIds = new Set(roster.data)
  const unassigned = pool.data?.filter(p => rosterIds.has(p.id) && !participants.has(p.id)) ?? []
  const choices = [...players,...unassigned]
  const key = 'home-player:' + league.id
  let session = selections.get(key)
  try {
    session ??= sessionStorage.getItem(key) ?? undefined
  } catch {
    /* private browsing */
  }
  const playerId = personalId(session, linked, preference.playerId)
  return {
    ...preference,
    playerId,
    choices,
    player: choices.find((p) => p.id === playerId),
    selectPlayer(id: string | null) {
      if (id) selections.set(key, id)
      else selections.delete(key)
      try {
        if (id) sessionStorage.setItem(key, id)
        else sessionStorage.removeItem(key)
      } catch {
        /* retain in memory */
      }
      preference.selectPlayer(id)
    },
  }
}
