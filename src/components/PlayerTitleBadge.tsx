import { useLeagueHolidayTheme } from '../features/holiday-theme/LeagueHolidayThemeContext'
import type { PlayerTitle } from '../types'

interface PlayerTitleBadgeProps {
  title: PlayerTitle
  size?: 'sm' | 'md'
  tone?: 'light' | 'dark'
}

export function PlayerTitleBadge({
  title,
  size = 'sm',
  tone = 'dark',
}: PlayerTitleBadgeProps) {
  const { quietHonors } = useLeagueHolidayTheme()
  const toneClass = quietHonors
    ? 'border border-ds-border-subtle bg-ds-elevated text-ds-muted'
    : tone === 'dark'
      ? 'border border-amber-400/35 bg-amber-500/15 text-amber-200'
      : 'bg-amber-100 text-amber-900'

  return (
    <div className={size === 'md' ? 'mt-2' : 'mt-0.5'}>
      <span
        className={`inline-flex max-w-full items-center break-words rounded-full font-semibold [overflow-wrap:anywhere] ${toneClass} ${
          size === 'md' ? 'px-3 py-1 text-sm' : 'px-2 py-0.5 text-[11px]'
        }`}
      >
        {title.label}
      </span>
    </div>
  )
}
