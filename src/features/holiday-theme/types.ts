import type { ComponentType, LazyExoticComponent, ReactNode } from 'react'

export type HolidayThemeId = 'christmas' | 'minimalist'

export type HolidayNavIconSlot =
  | '/'
  | '/live'
  | '/matches'
  | '/standings'
  | '/rankings'
  | '/bets'
  | '/account'
  | '/setup'
  | '/players'
  | '/admin/themes'
  | '/admin/leagues/new'
  | 'more'

export interface HolidayThemeDecorationsProps {
  reducedEffects: boolean
}

export interface HolidayThemeNavIconProps {
  slot: HolidayNavIconSlot
  active?: boolean
  className?: string
}

export interface HolidayLoadingScreenProps {
  label: string
  title?: string
}

export interface HolidayLoadingPanelProps {
  label: string
}

export interface HolidayThemeDefinition {
  id: HolidayThemeId
  labelKey: string
  descriptionKey: string
  emoji: string
  /** Swatch hexes shown in the player switcher & admin picker [bg, surface, accent, secondaryAccent]. */
  swatches: readonly [string, string, string, string]
  /** When true, replaces animated honor shaders, gleams, and ornate badges with subtle text labels. */
  quietHonors?: boolean
  /** Optional lazy-loaded full-viewport ambient effects (snowfall, blossoms, lanterns, etc.). */
  Decorations?: LazyExoticComponent<ComponentType<HolidayThemeDecorationsProps>>
  /** Optional decorative trim attached to the bottom edge of the sticky league header. */
  HeaderTrim?: ComponentType
  /** Optional decorative trim attached to the top edge of the mobile bottom navigation bar. */
  BottomNavTrim?: ComponentType
  /** Optional playful accessory perched on the league logo / monogram. */
  LogoAccessory?: ComponentType
  /** Optional mini festive accessory perched on highlighted player avatars. */
  AvatarAccessory?: ComponentType<{ size?: 'sm' | 'md' }>
  /** Optional theme-specific custom nav icons for bottom menu bar & desktop/More nav. */
  renderNavIcon?: (props: HolidayThemeNavIconProps) => ReactNode | null
  /** Optional custom full-viewport loading screen for this theme. */
  LoadingScreen?: ComponentType<HolidayLoadingScreenProps>
  /** Optional custom in-page section loading panel for this theme. */
  LoadingPanel?: ComponentType<HolidayLoadingPanelProps>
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
