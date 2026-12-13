import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { startLocalSupabase } from '../../scripts/test-support/local-supabase.mjs'

const state = vi.hoisted(() => ({ client: null as SupabaseClient | null }))
vi.mock('./supabase', () => ({
  supabase: {
    rpc: (name: string, args: Record<string, unknown>) => state.client!.rpc(name, args),
    from: (table: string) => state.client!.from(table),
  },
}))

import { setMyPlayerAvatarUrl } from './playerAvatarApi'
import { renameMyPlayer } from './playerNameApi'
import { fetchMyPlayerAccount, linkPlayerAccount, unlinkPlayerAccount } from './betsApi'
import { fetchPlayerPool } from './api'
import { fetchSharedPlayerIdentities } from './leagueApi'

let api: Awaited<ReturnType<typeof startLocalSupabase>>
const client = (token?: string) =>
  createClient(api.url, 'local-anon-key', {
    global: { headers: token ? { Authorization: `Bearer ${token}` } : {} },
    auth: { persistSession: false, autoRefreshToken: false },
  })

let owner: Awaited<ReturnType<typeof api.addAccount>>
let playerId: string
let otherId: string

beforeAll(async () => {
  api = await startLocalSupabase()
  playerId = api.seeded!.players[0]!.id
  otherId = api.seeded!.players[1]!.id
  owner = await api.addAccount({ email: 'avatar-owner@example.test' })
  state.client = client(api.token)
  await linkPlayerAccount(playerId, owner.email)
}, 20000)

afterAll(async () => {
  await api?.close()
})

describe('Linked player self-service profile pictures', () => {
  it('saves, exposes across leagues, preserves on rename, and clears the caller avatar', async () => {
    const avatarUrl = `https://example.supabase.co/storage/v1/object/public/player-avatars/${playerId}/avatar?v=1734100000000`
    state.client = client(owner.token)

    const saved = await setMyPlayerAvatarUrl(playerId, avatarUrl)
    expect(saved).toMatchObject({ playerId, avatarUrl })
    expect(await fetchMyPlayerAccount()).toEqual(saved)

    const pool = await fetchPlayerPool(api.seeded!.leagueId)
    expect(pool.find((p) => p.id === playerId)?.avatar_url).toBe(avatarUrl)

    const shared = await fetchSharedPlayerIdentities()
    expect(shared.find((p) => p.id === playerId)?.avatarUrl).toBe(avatarUrl)

    // Renaming retains the profile picture in the returned account object.
    const renamed = await renameMyPlayer(playerId, 'Avatar Test Player')
    expect(renamed).toEqual({ playerId, name: 'Avatar Test Player', avatarUrl })

    const cleared = await setMyPlayerAvatarUrl(playerId, null)
    expect(cleared).toEqual({ playerId, name: 'Avatar Test Player' })
    expect(await fetchMyPlayerAccount()).toEqual({ playerId, name: 'Avatar Test Player' })
  })

  it('rejects anonymous callers, unlinked users, other players, invalid URLs, and stale links', async () => {
    const ownUrl = `https://example.supabase.co/storage/v1/object/public/player-avatars/${playerId}/avatar?v=1`
    const otherUrl = `https://example.supabase.co/storage/v1/object/public/player-avatars/${otherId}/avatar?v=1`

    state.client = client()
    await expect(setMyPlayerAvatarUrl(playerId, ownUrl)).rejects.toMatchObject({ code: '42501' })

    const unlinked = await api.addAccount({ email: 'avatar-unlinked@example.test' })
    state.client = client(unlinked.token)
    await expect(setMyPlayerAvatarUrl(playerId, ownUrl)).rejects.toMatchObject({ code: '42501' })

    state.client = client(owner.token)
    await expect(setMyPlayerAvatarUrl(otherId, otherUrl)).rejects.toMatchObject({ code: '42501' })

    for (const invalidUrl of [
      '',
      '   ',
      'javascript:alert(1)',
      'https://evil.example/avatar.png',
      otherUrl,
      `https://evil.example/extra/storage/v1/object/public/player-avatars/${playerId}/avatar`,
    ]) {
      await expect(setMyPlayerAvatarUrl(playerId, invalidUrl)).rejects.toMatchObject({ code: '22023' })
    }

    // Stale form rejected after unlinking and relinking to another player.
    state.client = client(api.token)
    await unlinkPlayerAccount(playerId, owner.email, crypto.randomUUID())
    state.client = client(owner.token)
    await expect(setMyPlayerAvatarUrl(playerId, ownUrl)).rejects.toMatchObject({ code: '42501' })

    state.client = client(api.token)
    await linkPlayerAccount(otherId, owner.email)
    state.client = client(owner.token)
    await expect(setMyPlayerAvatarUrl(playerId, ownUrl)).rejects.toMatchObject({ code: '42501' })
    expect(await setMyPlayerAvatarUrl(otherId, otherUrl)).toMatchObject({
      playerId: otherId,
      avatarUrl: otherUrl,
    })
  })
})
