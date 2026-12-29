import { isRegisteredHolidayTheme } from './registry'
import type { HolidayThemeId } from './types'

export const ACTIVE_HOLIDAY_THEME_STORAGE_KEY = 'sdsap-active-holiday-theme-v1'

/**
 * Reads the last active league holiday theme cached for instant first-load theming
 * (used only on league bootstrap routes before `LeagueHolidayThemeProvider` mounts).
 */
export function readCachedHolidayTheme(): HolidayThemeId | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(ACTIVE_HOLIDAY_THEME_STORAGE_KEY)
    return isRegisteredHolidayTheme(raw) ? raw : null
  } catch {
    return null
  }
}

export function writeCachedHolidayTheme(theme: HolidayThemeId | null): void {
  if (typeof window === 'undefined') return
  try {
    if (theme) {
      window.localStorage.setItem(ACTIVE_HOLIDAY_THEME_STORAGE_KEY, theme)
    } else {
      window.localStorage.removeItem(ACTIVE_HOLIDAY_THEME_STORAGE_KEY)
    }
  } catch {
    // Storage may be unavailable in restricted browsing modes.
  }
}
