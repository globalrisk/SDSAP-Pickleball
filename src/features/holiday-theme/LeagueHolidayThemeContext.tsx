import {
  createContext,
  Suspense,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useAuth } from '../../context/AuthContext'
import {
  getHolidayThemeDefinition,
  resolveAvailableHolidayThemes,
  resolveEffectiveHolidayTheme,
} from './registry'
import type { HolidayThemeDefinition, HolidayThemeId } from './types'
import { useMyHolidayThemeQuery, useSaveMyHolidayTheme } from './useHolidayTheme'
import { readCachedHolidayTheme, writeCachedHolidayTheme } from './themeHint'

interface LeagueHolidayThemeContextValue {
  playerId: string | null
  availableThemes: HolidayThemeDefinition[]
  savedTheme: HolidayThemeId | null
  effectiveTheme: HolidayThemeId | null
  activeDefinition: HolidayThemeDefinition | null
  quietHonors: boolean
  reducedEffects: boolean
  isLoading: boolean
  isSaving: boolean
  saveError: Error | null
  adminPreviewTheme: HolidayThemeId | null
  setAdminPreviewTheme: (theme: HolidayThemeId | null) => void
  selectTheme: (theme: HolidayThemeId | null) => Promise<void>
  setReducedEffects: (reduced: boolean) => Promise<void>
}

const DEFAULT_CONTEXT: LeagueHolidayThemeContextValue = {
  playerId: null,
  availableThemes: [],
  savedTheme: null,
  effectiveTheme: null,
  activeDefinition: null,
  quietHonors: false,
  reducedEffects: false,
  isLoading: false,
  isSaving: false,
  saveError: null,
  adminPreviewTheme: null,
  setAdminPreviewTheme: () => {},
  selectTheme: async () => {},
  setReducedEffects: async () => {},
}

const LeagueHolidayThemeContext = createContext<LeagueHolidayThemeContextValue>(DEFAULT_CONTEXT)

export function useLeagueHolidayTheme() {
  return useContext(LeagueHolidayThemeContext)
}

/**
 * Mount strictly inside league `AppLayout` so holiday themes apply only on league routes
 * (never on standalone `/team-duel` or `/match-planner`).
 * Applies `data-holiday-theme` to `<html>` while mounted so Radix portals inherit the full skin,
 * and cleans it up immediately on unmount.
 */
const EMPTY_GRANTS: readonly string[] = []

export function LeagueHolidayThemeProvider({ children }: { children: ReactNode }) {
  const { user, isAdmin, isLoading: authLoading } = useAuth()
  const stateQuery = useMyHolidayThemeQuery()
  const saveMutation = useSaveMyHolidayTheme()
  const [adminPreviewTheme, setAdminPreviewThemeState] = useState<HolidayThemeId | null>(null)
  const [cachedBootstrapTheme] = useState<HolidayThemeId | null>(() => readCachedHolidayTheme())

  useEffect(() => {
    if (!isAdmin) setAdminPreviewThemeState(null)
  }, [isAdmin])

  const isQueryHydrating =
    Boolean(user) && !stateQuery.isError && (stateQuery.isPending || stateQuery.isPlaceholderData)
  const isThemeHydrating = Boolean(authLoading) || isQueryHydrating
  const hasAuthoritativeState =
    !authLoading && (!user || (stateQuery.isSuccess && !stateQuery.isPlaceholderData))

  const state = user ? stateQuery.data : undefined
  const grantedThemes = state?.grantedThemes ?? EMPTY_GRANTS
  const savedTheme = resolveEffectiveHolidayTheme({
    activeTheme: state?.activeTheme ?? null,
    grantedThemes,
  })
  const resolvedTheme = resolveEffectiveHolidayTheme({
    activeTheme: state?.activeTheme ?? null,
    grantedThemes,
    adminPreviewTheme: isAdmin ? adminPreviewTheme : null,
  })
  const effectiveTheme = isThemeHydrating
    ? ((isAdmin ? adminPreviewTheme : null) ?? cachedBootstrapTheme)
    : resolvedTheme
  const activeDefinition = getHolidayThemeDefinition(effectiveTheme)
  const quietHonors = Boolean(activeDefinition?.quietHonors)
  const availableThemes = useMemo(
    () => resolveAvailableHolidayThemes(grantedThemes),
    [grantedThemes],
  )
  const reducedEffects = state?.reducedEffects ?? false

  useEffect(() => {
    if (!hasAuthoritativeState) return
    writeCachedHolidayTheme(user ? savedTheme : null)
  }, [hasAuthoritativeState, user, savedTheme])

  useLayoutEffect(() => {
    const root = document.documentElement
    if (effectiveTheme) {
      root.dataset.holidayTheme = effectiveTheme
    } else {
      delete root.dataset.holidayTheme
    }
    return () => {
      delete root.dataset.holidayTheme
    }
  }, [effectiveTheme])

  const value = useMemo<LeagueHolidayThemeContextValue>(
    () => ({
      playerId: state?.playerId ?? null,
      availableThemes,
      savedTheme,
      effectiveTheme,
      activeDefinition,
      quietHonors,
      reducedEffects,
      isLoading: isThemeHydrating,
      isSaving: saveMutation.isPending,
      saveError: saveMutation.error instanceof Error ? saveMutation.error : null,
      adminPreviewTheme: isAdmin ? adminPreviewTheme : null,
      setAdminPreviewTheme: (theme) => {
        if (isAdmin) setAdminPreviewThemeState(theme)
      },
      selectTheme: async (theme) => {
        await saveMutation.mutateAsync({
          themeKey: theme,
          reducedEffects,
        })
      },
      setReducedEffects: async (reduced) => {
        await saveMutation.mutateAsync({
          themeKey: savedTheme,
          reducedEffects: reduced,
        })
      },
    }),
    [
      state?.playerId,
      availableThemes,
      savedTheme,
      effectiveTheme,
      activeDefinition,
      quietHonors,
      reducedEffects,
      isThemeHydrating,
      saveMutation,
      isAdmin,
      adminPreviewTheme,
    ],
  )

  const Decorations = activeDefinition?.Decorations ?? null

  return (
    <LeagueHolidayThemeContext.Provider value={value}>
      {Decorations ? (
        <Suspense fallback={null}>
          <Decorations reducedEffects={reducedEffects} />
        </Suspense>
      ) : null}
      {children}
    </LeagueHolidayThemeContext.Provider>
  )
}
