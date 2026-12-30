import { lazy } from 'react'
import type { HolidayThemeDefinition, HolidayThemeId } from './types'
import {
  ChristmasAvatarAccessory,
  ChristmasBottomNavTrim,
  ChristmasHeaderTrim,
  ChristmasLogoAccessory,
  renderChristmasNavIcon,
} from './themes/christmas/ChristmasIcons'
import {
  ChristmasLoadingPanel,
  ChristmasLoadingScreen,
} from './themes/christmas/ChristmasLoading'
import {
  MinimalistLoadingPanel,
  MinimalistLoadingScreen,
} from './themes/minimalist/MinimalistLoading'
import './surface-bridge.css'
import './themes/christmas/christmas.css'
import './themes/minimalist/minimalist.css'

/**
 * Central registry of holiday themes.
 * To add a future theme (e.g. 'tet', 'halloween'), add a folder under `./themes/<id>/`,
 * import its stylesheet & optional icon/trim/loading slots here, and append its definition to `HOLIDAY_THEMES`.
 * Removing an entry safely falls back any saved preference to the default theme.
 */
export const HOLIDAY_THEMES: readonly HolidayThemeDefinition[] = [
  {
    id: 'christmas',
    labelKey: 'holidayThemes.themes.christmas.name',
    descriptionKey: 'holidayThemes.themes.christmas.description',
    emoji: '🎄',
    swatches: ['#1A0B10', '#122E23', '#F5C451', '#DC2626'],
    Decorations: lazy(() => import('./themes/christmas/ChristmasDecorations')),
    HeaderTrim: ChristmasHeaderTrim,
    BottomNavTrim: ChristmasBottomNavTrim,
    LogoAccessory: ChristmasLogoAccessory,
    AvatarAccessory: ChristmasAvatarAccessory,
    renderNavIcon: renderChristmasNavIcon,
    LoadingScreen: ChristmasLoadingScreen,
    LoadingPanel: ChristmasLoadingPanel,
  },
  {
    id: 'minimalist',
    labelKey: 'holidayThemes.themes.minimalist.name',
    descriptionKey: 'holidayThemes.themes.minimalist.description',
    emoji: '◐',
    swatches: ['#0B0D10', '#13161C', '#22C55E', '#8B94A5'],
    quietHonors: true,
    LoadingScreen: MinimalistLoadingScreen,
    LoadingPanel: MinimalistLoadingPanel,
  },
] as const

const themeById = new Map<string, HolidayThemeDefinition>(
  HOLIDAY_THEMES.map((theme) => [theme.id, theme]),
)

export function isRegisteredHolidayTheme(value: string | null | undefined): value is HolidayThemeId {
  return Boolean(value && themeById.has(value))
}

export function getHolidayThemeDefinition(id: string | null | undefined): HolidayThemeDefinition | null {
  if (!id) return null
  return themeById.get(id) ?? null
}

/**
 * Filter a list of DB-granted theme keys down to those currently registered in code.
 */
export function resolveAvailableHolidayThemes(grantedKeys: readonly string[]): HolidayThemeDefinition[] {
  const seen = new Set<string>()
  const resolved: HolidayThemeDefinition[] = []
  for (const key of grantedKeys) {
    if (seen.has(key)) continue
    const def = themeById.get(key)
    if (def) {
      seen.add(key)
      resolved.push(def)
    }
  }
  return resolved
}

/**
 * Resolve the effective theme ID from the player's DB state (or an admin local preview override).
 * Guarantees that revoked or unregistered themes safely fall back to null (default theme).
 */
export function resolveEffectiveHolidayTheme({
  activeTheme,
  grantedThemes,
  adminPreviewTheme,
}: {
  activeTheme: string | null
  grantedThemes: readonly string[]
  adminPreviewTheme?: HolidayThemeId | null
}): HolidayThemeId | null {
  if (adminPreviewTheme && isRegisteredHolidayTheme(adminPreviewTheme)) {
    return adminPreviewTheme
  }
  if (activeTheme && isRegisteredHolidayTheme(activeTheme) && grantedThemes.includes(activeTheme)) {
    return activeTheme
  }
  return null
}
