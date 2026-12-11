import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchActiveSeason, fetchSeasons } from '../lib/api'
import type { Season } from '../types'
import { useLeague } from './LeagueContext'

const STORAGE_KEY = 'pickleball-selected-season-id'
const EMPTY_SEASONS: Season[] = []

type SeasonChangeGuard = (seasonId: string, proceed: () => void) => void

interface SeasonContextValue {
  seasons: Season[]
  selectedSeason: Season | null
  activeSeason: Season | null
  isLoading: boolean
  isError: boolean
  error: Error | null
  setSelectedSeasonId: (seasonId: string) => void
  registerSeasonChangeGuard: (guard: SeasonChangeGuard) => () => void
  isSelectedSeasonActive: boolean
}

const SeasonContext = createContext<SeasonContextValue | null>(null)

export function SeasonProvider({ children }: { children: ReactNode }) {
  const { league } = useLeague()
  const seasonsQuery = useQuery({
    queryKey: ['seasons', league.id],
    queryFn: () => fetchSeasons(league.id),
  })

  const activeSeasonQuery = useQuery({
    queryKey: ['seasons', league.id, 'active'],
    queryFn: () => fetchActiveSeason(league.id),
  })

  const seasons = seasonsQuery.data ?? EMPTY_SEASONS
  const activeSeason = activeSeasonQuery.data ?? null

  const [selectedSeasonId, setSelectedSeasonIdState] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null
    return localStorage.getItem(`${STORAGE_KEY}:${league.id}`)
  })

  useEffect(() => {
    if (seasons.length === 0) return

    const stored = selectedSeasonId
      ? seasons.find((s) => s.id === selectedSeasonId)
      : null

    if (stored) return

    const fallback = activeSeason ?? seasons[0]
    if (fallback) {
      setSelectedSeasonIdState(fallback.id)
      localStorage.setItem(`${STORAGE_KEY}:${league.id}`, fallback.id)
    }
  }, [seasons, selectedSeasonId, activeSeason, league.id])

  const seasonChangeGuard = useRef<SeasonChangeGuard | null>(null)
  const registerSeasonChangeGuard = useCallback<SeasonContextValue['registerSeasonChangeGuard']>((guard) => {
    seasonChangeGuard.current = guard
    return () => {
      if (seasonChangeGuard.current === guard) seasonChangeGuard.current = null
    }
  }, [])

  const setSelectedSeasonId = useCallback((seasonId: string) => {
    const proceed = () => {
      setSelectedSeasonIdState(seasonId)
      localStorage.setItem(`${STORAGE_KEY}:${league.id}`, seasonId)
    }
    if (seasonChangeGuard.current) seasonChangeGuard.current(seasonId, proceed)
    else proceed()
  }, [league.id])

  const selectedSeason = useMemo(
    () => seasons.find((s) => s.id === selectedSeasonId) ?? activeSeason ?? seasons[0] ?? null,
    [seasons, selectedSeasonId, activeSeason],
  )

  const value = useMemo(
    (): SeasonContextValue => ({
      seasons,
      selectedSeason,
      activeSeason,
      isLoading: seasonsQuery.isLoading || activeSeasonQuery.isLoading,
      isError: seasonsQuery.isError || activeSeasonQuery.isError,
      error: (seasonsQuery.error ?? activeSeasonQuery.error) as Error | null,
      setSelectedSeasonId,
      registerSeasonChangeGuard,
      isSelectedSeasonActive: selectedSeason?.status === 'active',
    }),
    [
      seasons,
      selectedSeason,
      activeSeason,
      seasonsQuery.isLoading,
      activeSeasonQuery.isLoading,
      seasonsQuery.isError,
      activeSeasonQuery.isError,
      seasonsQuery.error,
      activeSeasonQuery.error,
      setSelectedSeasonId,
      registerSeasonChangeGuard,
    ],
  )

  return <SeasonContext.Provider value={value}>{children}</SeasonContext.Provider>
}

export function useSeason() {
  const context = useContext(SeasonContext)
  if (!context) {
    throw new Error('useSeason must be used within SeasonProvider')
  }
  return context
}
