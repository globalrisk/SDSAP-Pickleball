import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { startLocalSupabase } from '../../scripts/test-support/local-supabase.mjs'

const mocked = vi.hoisted(() => ({ client: null as SupabaseClient | null }))
vi.mock('./supabase', () => ({
  supabase: {
    from(table: string) { return mocked.client!.from(table) },
    rpc(name: string, args: Record<string, unknown>) { return mocked.client!.rpc(name, args) },
  },
}))

import { createPoolPlayer, fetchPlayerPool } from './api'
import { addExistingPlayerToLeague, createLeagueWithSetup, createSharedPlayer } from './leagueApi'
import { buildRatingsReplacement } from './ratingRepository'
import { isValidStartingRating } from './ratings'

describe('decoupled global player seeds and always-1500 league Elo', () => {
  it('validates starting Global Elo inputs', () => {
    expect(isValidStartingRating('1500')).toBe(true)
    expect(isValidStartingRating('800')).toBe(true)
    expect(isValidStartingRating('2500')).toBe(true)
    expect(isValidStartingRating(' 1750 ')).toBe(true)
    expect(isValidStartingRating('')).toBe(false)
    expect(isValidStartingRating('799')).toBe(false)
    expect(isValidStartingRating('2501')).toBe(false)
    expect(isValidStartingRating('1500.5')).toBe(false)
    expect(isValidStartingRating('abc')).toBe(false)
  })

  it('seeds Global Elo on new player creation while keeping league Elo at 1500', async () => {
    const api = await startLocalSupabase()
    try {
      const { leagueId } = api.seeded!
      const db = createClient(api.url, 'local-anon-key', {
        global: { headers: { Authorization: `Bearer ${api.token}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      })
      mocked.client = db

      // 1. Create a new player directly in a league with Global Elo 1850.
      const leagueAce = await createPoolPlayer(leagueId, 'New Ace', 1850)
      expect(leagueAce.rating).toBe(1500)
      expect(leagueAce.initial_rating).toBe(1500)
      expect(leagueAce.rating_deviation).toBeCloseTo(275, 10)

      const leaguePool = await fetchPlayerPool(leagueId)
      const aceLocal = leaguePool.find((p) => p.id === leagueAce.id)!
      expect(aceLocal.rating).toBe(1500)
      expect(aceLocal.initial_rating).toBe(1500)

      const balancing = await fetchPlayerPool(leagueId, 'balancing')
      const aceGlobal = balancing.find((p) => p.id === leagueAce.id)!
      expect(aceGlobal.rating).toBe(1850)
      expect(aceGlobal.rating_deviation).toBe(275)

      // 2. Create a shared directory player with Global Elo 1740 and add to league.
      const dirId = await createSharedPlayer('Directory Pro', 1740)
      await addExistingPlayerToLeague(leagueId, dirId)
      const dirBalancing = (await fetchPlayerPool(leagueId, 'balancing')).find((p) => p.id === dirId)!
      expect(dirBalancing.rating).toBe(1740)
      expect(dirBalancing.rating_deviation).toBe(275)
      const dirLocal = (await fetchPlayerPool(leagueId)).find((p) => p.id === dirId)!
      expect(dirLocal.rating).toBe(1500)
      expect(dirLocal.initial_rating).toBe(1500)

      // 3. Create a new league with both an existing player and a brand-new player.
      const atomicNewId = crypto.randomUUID()
      const { league: secondLeague } = await createLeagueWithSetup({
        name: 'Second League',
        seasonName: 'Season 1',
        players: [
          { id: leagueAce.id, name: leagueAce.name, isNew: false, initialRating: 1500 },
          { id: atomicNewId, name: 'Fresh Pro', isNew: true, initialRating: 1920 },
          { id: dirId, name: 'Directory Pro', isNew: false, initialRating: 1500 },
          { id: api.seeded!.players[0]!.id, name: api.seeded!.players[0]!.name, isNew: false, initialRating: 1500 },
        ],
        teams: [],
      })

      const secondLocal = await fetchPlayerPool(secondLeague.id)
      expect(secondLocal.every((p) => p.rating === 1500 && p.initial_rating === 1500 && p.rating_deviation === 275)).toBe(true)

      const secondBalancing = await fetchPlayerPool(secondLeague.id, 'balancing')
      expect(secondBalancing.find((p) => p.id === leagueAce.id)?.rating).toBe(1850)
      expect(secondBalancing.find((p) => p.id === dirId)?.rating).toBe(1740)
      expect(secondBalancing.find((p) => p.id === atomicNewId)?.rating).toBe(1920)

      // 4. Ratings replay starts local league at 1500 and global replay at each player's global seed.
      const replacement = await buildRatingsReplacement(db, secondLeague.id)
      expect(replacement.playerRatings.every((p) => p.rating === 1500)).toBe(true)
      expect(replacement.global.playerRatings.find((p) => p.id === leagueAce.id)?.rating).toBe(1850)
      expect(replacement.global.playerRatings.find((p) => p.id === dirId)?.rating).toBe(1740)
      expect(replacement.global.playerRatings.find((p) => p.id === atomicNewId)?.rating).toBe(1920)
    } finally {
      mocked.client = null
      await api.close()
    }
  }, 30000)
})
