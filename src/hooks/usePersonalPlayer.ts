import { useLeague } from '../context/LeagueContext'
import { usePlayerPreference } from './usePlayerPreference'
import type { NamedPoolPlayer } from '../lib/playerMatches'

const selections = new Map<string,string>()

export function personalId(session?: string, linked?: string | null, saved?: string | null) {
  return session || linked || saved || null
}

export function usePersonalPlayer(players: NamedPoolPlayer[], linked?: string | null) {
  const { league } = useLeague()
  const preference = usePlayerPreference()
  const key = 'home-player:' + league.id
  let session = selections.get(key)
  try { session ??= sessionStorage.getItem(key) ?? undefined } catch { /* private browsing */ }
  const playerId = personalId(session, linked, preference.playerId)
  return {
    ...preference, playerId, player: players.find(p => p.id === playerId),
    selectPlayer(id: string | null) {
      if (id) selections.set(key,id)
      else selections.delete(key)
      try {
        if (id) sessionStorage.setItem(key,id)
        else sessionStorage.removeItem(key)
      } catch { /* retain in memory */ }
      preference.selectPlayer(id)
    },
  }
}
