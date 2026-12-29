import { useId, type ReactNode } from 'react'
import { useLeagueHolidayTheme } from '../../features/holiday-theme/LeagueHolidayThemeContext'
import { getHolidayThemeDefinition } from '../../features/holiday-theme/registry'
import type { HolidayThemeId } from '../../features/holiday-theme/types'
import { Card } from './Card'

function HextechLoaderEmblem({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const uid = useId().replace(/:/g, '')
  const arcId = `hex-arc-${uid}`
  const ringId = `hex-ring-${uid}`
  const isLarge = size === 'lg'

  return (
    <div
      aria-hidden="true"
      className={`relative flex shrink-0 items-center justify-center ${isLarge ? 'size-24 sm:size-28' : 'size-16 sm:size-18'}`}
    >
      <div
        className="ds-loading-core-glow pointer-events-none absolute -inset-3 rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(46, 229, 165, 0.22) 0%, rgba(200, 170, 110, 0.14) 44%, transparent 72%)',
        }}
      />

      <svg
        className="absolute inset-0 h-full w-full overflow-visible"
        viewBox="0 0 96 96"
        fill="none"
      >
        <defs>
          <linearGradient id={arcId} x1="8" y1="8" x2="88" y2="88" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--color-ds-accent)" />
            <stop offset="55%" stopColor="var(--color-ds-gold-bright)" />
            <stop offset="100%" stopColor="var(--color-ds-gold)" stopOpacity="0.15" />
          </linearGradient>
          <linearGradient id={ringId} x1="48" y1="4" x2="48" y2="92" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--color-ds-gold-bright)" stopOpacity="0.6" />
            <stop offset="50%" stopColor="var(--color-ds-gold)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--color-ds-gold-dim)" stopOpacity="0.45" />
          </linearGradient>
        </defs>

        {/* Outer engraved compass ring */}
        <g className="ds-loading-orbit-slow">
          <circle
            cx="48"
            cy="48"
            r="43"
            stroke={`url(#${ringId})`}
            strokeWidth="1"
            strokeDasharray="6 6"
          />
          <polygon points="48,1.5 50.5,5 48,8.5 45.5,5" fill="var(--color-ds-gold-bright)" opacity="0.85" />
          <polygon points="48,87.5 50.5,91 48,94.5 45.5,91" fill="var(--color-ds-gold)" opacity="0.65" />
          <polygon points="1.5,48 5,50.5 8.5,48 5,45.5" fill="var(--color-ds-gold)" opacity="0.65" />
          <polygon points="87.5,48 91,50.5 94.5,48 91,45.5" fill="var(--color-ds-gold)" opacity="0.65" />
        </g>

        {/* Recessed track */}
        <circle
          cx="48"
          cy="48"
          r="35"
          stroke="var(--color-ds-border-subtle)"
          strokeWidth="2.5"
        />

        {/* Sweeping Hextech energy arc */}
        <g className="ds-loading-orbit">
          <circle
            cx="48"
            cy="48"
            r="35"
            stroke={`url(#${arcId})`}
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray="72 150"
          />
          <circle cx="48" cy="13" r="2.2" fill="var(--color-ds-accent-soft)" />
        </g>
      </svg>

      {/* Center forged Hextech crest shield */}
      <span
        className={`ds-hex-shield relative inline-flex items-center justify-center p-[1.5px] shadow-[0_6px_18px_rgba(0,0,0,0.65)] ${
          isLarge ? 'size-12 sm:size-13' : 'size-8.5 sm:size-9'
        }`}
        style={{
          background:
            'linear-gradient(180deg, var(--color-ds-gold-bright), var(--color-ds-gold), var(--color-ds-gold-dim))',
        }}
      >
        <span className="ds-hex-shield flex h-full w-full items-center justify-center bg-gradient-to-b from-[#173049] via-[#0d1c30] to-[#081b22]">
          <svg
            className={isLarge ? 'size-6 text-ds-gold-bright' : 'size-4 text-ds-gold-bright'}
            viewBox="0 0 24 24"
            fill="none"
          >
            <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6" opacity="0.92" />
            <circle cx="9.2" cy="9.4" r="1.1" fill="var(--color-ds-accent)" />
            <circle cx="14.8" cy="9.4" r="1.1" fill="var(--color-ds-accent)" />
            <circle cx="12" cy="12.2" r="1.25" fill="currentColor" />
            <circle cx="9.2" cy="14.8" r="1.1" fill="var(--color-ds-accent)" />
            <circle cx="14.8" cy="14.8" r="1.1" fill="var(--color-ds-accent)" />
          </svg>
        </span>
      </span>
    </div>
  )
}

function HextechProgressRail({ className = 'w-36' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`relative h-[3px] overflow-hidden rounded-full bg-ds-header/95 ring-1 ring-ds-gold/25 ${className}`}
    >
      <div
        className="ds-loading-sweep h-full w-2/5 rounded-full"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, var(--color-ds-accent) 42%, var(--color-ds-gold-bright) 78%, transparent 100%)',
          boxShadow: '0 0 12px rgba(46, 229, 165, 0.55)',
        }}
      />
    </div>
  )
}

export function LoadingPanel({ label }: { label: string }) {
  const { activeDefinition } = useLeagueHolidayTheme()
  const ThemedPanel = activeDefinition?.LoadingPanel
  if (ThemedPanel) {
    return <ThemedPanel label={label} />
  }

  return (
    <Card
      tone="elevated"
      role="status"
      aria-live="polite"
      className="relative flex flex-col items-center justify-center gap-4 overflow-hidden px-5 py-11 text-center sm:py-13"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-24"
        style={{
          background:
            'radial-gradient(ellipse 68% 90% at 50% 0%, rgba(200, 170, 110, 0.14), transparent 72%)',
        }}
      />
      <HextechLoaderEmblem size="md" />
      <div className="relative flex flex-col items-center gap-2.5">
        <p className="font-[var(--font-display)] text-xs font-bold tracking-[0.16em] text-ds-gold-bright uppercase sm:text-sm">
          {label}
        </p>
        <HextechProgressRail className="w-32 sm:w-40" />
      </div>
    </Card>
  )
}

export function AppLoadingScreen({
  label,
  title = 'SDSAP Pickleball',
  themeId,
}: {
  label: string
  title?: string
  themeId?: HolidayThemeId | null
}) {
  const { activeDefinition } = useLeagueHolidayTheme()
  const definition = activeDefinition ?? getHolidayThemeDefinition(themeId)
  const ThemedScreen = definition?.LoadingScreen
  if (ThemedScreen) {
    return <ThemedScreen label={label} title={title} />
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="ds-loading-canvas relative flex min-h-dvh w-full flex-col items-center justify-center overflow-hidden px-5 py-12 text-ds-text"
    >
      {/* Subtle architectural top gold hairline */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px"
        style={{
          background:
            'linear-gradient(90deg, transparent 8%, rgba(200, 170, 110, 0.45) 50%, transparent 92%)',
        }}
      />

      <div className="relative flex w-full max-w-xs flex-col items-center gap-6 text-center">
        <HextechLoaderEmblem size="lg" />

        <div className="flex flex-col items-center gap-2">
          <p
            className="font-[var(--font-display)] text-lg font-bold tracking-[0.16em] uppercase sm:text-xl"
            style={{
              background:
                'linear-gradient(180deg, #fffdf8 0%, var(--color-ds-gold-bright) 55%, var(--color-ds-gold) 100%)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
            }}
          >
            {title}
          </p>
          <div aria-hidden="true" className="flex items-center gap-2">
            <span className="h-px w-8 bg-gradient-to-r from-transparent to-ds-gold/60" />
            <span className="size-1.5 rotate-45 bg-ds-gold" />
            <span className="h-px w-8 bg-gradient-to-l from-transparent to-ds-gold/60" />
          </div>
        </div>

        <div className="flex flex-col items-center gap-2.5">
          <HextechProgressRail className="w-44 sm:w-52" />
          <p className="text-xs font-semibold tracking-[0.18em] text-ds-muted uppercase">
            {label}
          </p>
        </div>
      </div>
    </div>
  )
}

export function EmptyPanel({
  title,
  description,
  action,
  className = '',
}: {
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <Card tone="default" className={`flex flex-col items-start gap-3 sm:items-center sm:text-center ${className}`.trim()}>
      <p className="ds-card-title">{title}</p>
      {description ? <p className="max-w-md text-sm text-ds-muted">{description}</p> : null}
      {action ? <div className="mt-1 flex flex-wrap gap-2">{action}</div> : null}
    </Card>
  )
}

export function ErrorPanel({
  title,
  message,
  action,
  className = '',
}: {
  title: ReactNode
  message: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <Card tone="danger" role="alert" className={`space-y-2 ${className}`.trim()}>
      <p className="text-sm font-bold text-[#FECACA]">{title}</p>
      <p className="break-words text-sm text-rose-100/90">{message}</p>
      {action ? <div className="pt-1">{action}</div> : null}
    </Card>
  )
}

export type NoticeTone = 'info' | 'success' | 'warning' | 'danger'

const noticeClasses: Record<NoticeTone, string> = {
  info: 'border-sky-400/40 bg-[#0F2034] text-sky-100',
  success: 'border-ds-accent/45 bg-[#0C2425] text-emerald-100',
  warning: 'border-ds-gold/50 bg-[#211B11] text-amber-100',
  danger: 'border-[#F87171]/50 bg-[#25131B] text-rose-100',
}

export function NoticeBanner({
  tone = 'info',
  title,
  children,
  action,
  role = 'status',
  className = '',
}: {
  tone?: NoticeTone
  title?: ReactNode
  children?: ReactNode
  action?: ReactNode
  role?: 'status' | 'alert'
  className?: string
}) {
  return (
    <div
      role={role}
      className={`rounded-2xl border px-4 py-3.5 text-sm shadow-sm ${noticeClasses[tone]} ${className}`.trim()}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          {title ? <p className="font-bold">{title}</p> : null}
          {children ? <div className="leading-relaxed opacity-95">{children}</div> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    </div>
  )
}
