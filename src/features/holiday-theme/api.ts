import { supabase } from '../../lib/supabase'
import type { AdminPlayerThemeGrantRow, PlayerHolidayThemeState } from './types'

const EMPTY_STATE: PlayerHolidayThemeState = {
  playerId: null,
  grantedThemes: [],
  activeTheme: null,
  reducedEffects: false,
}

function normalizeState(raw: unknown): PlayerHolidayThemeState {
  if (!raw || typeof raw !== 'object') return EMPTY_STATE
  const record = raw as Record<string, unknown>
  return {
    playerId: typeof record.playerId === 'string' ? record.playerId : null,
    grantedThemes: Array.isArray(record.grantedThemes)
      ? record.grantedThemes.filter((item): item is string => typeof item === 'string')
      : [],
    activeTheme: typeof record.activeTheme === 'string' ? record.activeTheme : null,
    reducedEffects: Boolean(record.reducedEffects),
  }
}

export async function fetchMyHolidayThemeState(): Promise<PlayerHolidayThemeState> {
  const { data, error } = await supabase.rpc('get_my_holiday_theme_state')
  if (error) throw error
  return normalizeState(data)
}

export async function saveMyHolidayTheme({
  themeKey,
  reducedEffects,
}: {
  themeKey: string | null
  reducedEffects?: boolean
}): Promise<PlayerHolidayThemeState> {
  const { data, error } = await supabase.rpc('set_my_holiday_theme', {
    p_theme_key: themeKey,
    p_reduced_effects: reducedEffects ?? null,
  })
  if (error) throw error
  return normalizeState(data)
}

export async function fetchAdminHolidayThemeGrants(): Promise<AdminPlayerThemeGrantRow[]> {
  const { data, error } = await supabase.rpc('list_player_holiday_theme_grants')
  if (error) throw error
  if (!Array.isArray(data)) return []
  return data.map((row) => {
    const record = row as Record<string, unknown>
    return {
      playerId: String(record.playerId ?? ''),
      name: String(record.name ?? ''),
      status: String(record.status ?? 'active'),
      avatarUrl: typeof record.avatarUrl === 'string' ? record.avatarUrl : null,
      hasAccount: Boolean(record.hasAccount),
      leagueIds: Array.isArray(record.leagueIds)
        ? record.leagueIds.filter((item): item is string => typeof item === 'string')
        : [],
      grantedThemes: Array.isArray(record.grantedThemes)
        ? record.grantedThemes.filter((item): item is string => typeof item === 'string')
        : [],
      activeTheme: typeof record.activeTheme === 'string' ? record.activeTheme : null,
    }
  })
}

export async function grantHolidayThemeToPlayers(themeKey: string, playerIds: string[]): Promise<number> {
  const { data, error } = await supabase.rpc('grant_player_holiday_theme', {
    p_theme_key: themeKey,
    p_player_ids: playerIds,
  })
  if (error) throw error
  return typeof data === 'number' ? data : 0
}

export async function revokeHolidayThemeFromPlayers(themeKey: string, playerIds?: string[] | null): Promise<number> {
  const { data, error } = await supabase.rpc('revoke_player_holiday_theme', {
    p_theme_key: themeKey,
    p_player_ids: playerIds ?? null,
  })
  if (error) throw error
  return typeof data === 'number' ? data : 0
}
