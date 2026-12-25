import type { ComponentType, LazyExoticComponent } from 'react'

export type HolidayThemeId = 'christmas'

export interface HolidayThemeDecorationsProps {
  reducedEffects: boolean
}

export interface HolidayThemeDefinition {
  id: HolidayThemeId
  labelKey: string
  descriptionKey: string
  emoji: string
  /** Swatch hexes shown in the player switcher & admin picker [bg, surface, accent, secondaryAccent]. */
  swatches: readonly [string, string, string, string]
  Decorations: LazyExoticComponent<ComponentType<HolidayThemeDecorationsProps>>
}

export interface PlayerHolidayThemeState {
  playerId: string | null
  grantedThemes: string[]
  activeTheme: string | null
  reducedEffects: boolean
}

export interface AdminPlayerThemeGrantRow {
  playerId: string
  name: string
  status: string
  avatarUrl: string | null
  hasAccount: boolean
  leagueIds: string[]
  grantedThemes: string[]
  activeTheme: string | null
}
