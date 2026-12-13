import { supabase } from './supabase'
import type { PlayerAccount } from './betsApi'
import { preparePlayerAvatar } from './playerAvatar'

export const PLAYER_AVATAR_BUCKET = 'player-avatars'

export function playerAvatarObjectPath(playerId: string): string {
  return `${playerId}/avatar`
}

export async function setMyPlayerAvatarUrl(
  playerId: string,
  avatarUrl: string | null,
): Promise<PlayerAccount> {
  const { data, error } = await supabase.rpc('set_my_player_avatar', {
    p_expected_player_id: playerId,
    p_avatar_url: avatarUrl,
  })
  if (error) throw error
  return data as PlayerAccount
}

export async function uploadMyPlayerAvatar(
  playerId: string,
  file: File,
): Promise<PlayerAccount> {
  const prepared = await preparePlayerAvatar(file)
  const objectPath = playerAvatarObjectPath(playerId)
  const contentType = prepared.type || file.type || 'image/webp'

  const { error: uploadError } = await supabase.storage
    .from(PLAYER_AVATAR_BUCKET)
    .upload(objectPath, prepared, {
      cacheControl: '3600',
      contentType,
      upsert: true,
    })
  if (uploadError) throw uploadError

  const { data } = supabase.storage
    .from(PLAYER_AVATAR_BUCKET)
    .getPublicUrl(objectPath)
  const versionedUrl = `${data.publicUrl}?v=${Date.now()}`

  return setMyPlayerAvatarUrl(playerId, versionedUrl)
}

export async function removeMyPlayerAvatar(playerId: string): Promise<PlayerAccount> {
  const account = await setMyPlayerAvatarUrl(playerId, null)
  try {
    await supabase.storage
      .from(PLAYER_AVATAR_BUCKET)
      .remove([playerAvatarObjectPath(playerId)])
  } catch {
    // Clearing the database reference already removed the avatar from the app.
  }
  return account
}
