import type { ReactNode } from 'react'
import { useLeagueHolidayTheme } from './LeagueHolidayThemeContext'
import type { HolidayNavIconSlot } from './types'

export function HolidayHeaderTrim() {
  const { activeDefinition } = useLeagueHolidayTheme()
  const Trim = activeDefinition?.HeaderTrim
  return Trim ? <Trim /> : null
}

export function HolidayBottomNavTrim() {
  const { activeDefinition } = useLeagueHolidayTheme()
  const Trim = activeDefinition?.BottomNavTrim
  return Trim ? <Trim /> : null
}

export function HolidayLogoAccessory() {
  const { activeDefinition } = useLeagueHolidayTheme()
  const Accessory = activeDefinition?.LogoAccessory
  return Accessory ? <Accessory /> : null
}

export function HolidayAvatarAccessory({ size = 'sm' }: { size?: 'sm' | 'md' }) {
  const { activeDefinition } = useLeagueHolidayTheme()
  const Accessory = activeDefinition?.AvatarAccessory
  return Accessory ? <Accessory size={size} /> : null
}

/**
 * Renders the active holiday theme's bespoke icon for a navigation slot,
 * falling back seamlessly to `fallback` when no theme is active or the slot is not overridden.
 */
export function HolidayNavIcon({
  slot,
  active = false,
  className,
  fallback,
}: {
  slot: HolidayNavIconSlot
  active?: boolean
  className?: string
  fallback: ReactNode
}) {
  const { activeDefinition } = useLeagueHolidayTheme()
  const themedIcon = activeDefinition?.renderNavIcon?.({ slot, active, className })
  return <>{themedIcon ?? fallback}</>
}
