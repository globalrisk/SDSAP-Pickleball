import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../context/AuthContext'
import {
  fetchAdminHolidayThemeGrants,
  fetchMyHolidayThemeState,
  grantHolidayThemeToPlayers,
  revokeHolidayThemeFromPlayers,
  saveMyHolidayTheme,
} from './api'
import type { HolidayThemeId, PlayerHolidayThemeState } from './types'

export const myHolidayThemeQueryKey = (userId: string | undefined) =>
  ['my-holiday-theme', userId ?? null] as const

export const adminHolidayThemeGrantsQueryKey = ['admin-holiday-theme-grants'] as const

const EMPTY_STATE: PlayerHolidayThemeState = {
  playerId: null,
  grantedThemes: [],
  activeTheme: null,
  reducedEffects: false,
}

export function useMyHolidayThemeQuery() {
  const { user } = useAuth()
  return useQuery({
    queryKey: myHolidayThemeQueryKey(user?.id),
    queryFn: fetchMyHolidayThemeState,
    enabled: Boolean(user),
    placeholderData: EMPTY_STATE,
  })
}

export function useSaveMyHolidayTheme() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (params: { themeKey: string | null; reducedEffects?: boolean }) =>
      saveMyHolidayTheme(params),
    onSuccess: (nextState) => {
      queryClient.setQueryData(myHolidayThemeQueryKey(user?.id), nextState)
      void queryClient.invalidateQueries({ queryKey: adminHolidayThemeGrantsQueryKey })
    },
  })
}

export function useAdminHolidayThemeGrants() {
  const { isAdmin } = useAuth()
  return useQuery({
    queryKey: adminHolidayThemeGrantsQueryKey,
    queryFn: fetchAdminHolidayThemeGrants,
    enabled: isAdmin,
  })
}

export function useGrantHolidayTheme() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ themeKey, playerIds }: { themeKey: HolidayThemeId; playerIds: string[] }) =>
      grantHolidayThemeToPlayers(themeKey, playerIds),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: adminHolidayThemeGrantsQueryKey }),
        queryClient.invalidateQueries({ queryKey: myHolidayThemeQueryKey(user?.id) }),
      ])
    },
  })
}

export function useRevokeHolidayTheme() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ themeKey, playerIds }: { themeKey: HolidayThemeId; playerIds?: string[] | null }) =>
      revokeHolidayThemeFromPlayers(themeKey, playerIds ?? null),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: adminHolidayThemeGrantsQueryKey }),
        queryClient.invalidateQueries({ queryKey: myHolidayThemeQueryKey(user?.id) }),
      ])
    },
  })
}
