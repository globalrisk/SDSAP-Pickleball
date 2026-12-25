import type { ReactNode } from 'react'

export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

const badgeToneClasses: Record<StatusTone, { wrapper: string; dot: string }> = {
  neutral: {
    wrapper: 'bg-ds-elevated text-ds-muted',
    dot: 'bg-ds-border',
  },
  info: {
    wrapper: 'bg-sky-950/75 text-sky-100',
    dot: 'bg-sky-400',
  },
  success: {
    wrapper: 'bg-emerald-950/75 text-emerald-100',
    dot: 'bg-[#34D399]',
  },
  warning: {
    wrapper: 'bg-amber-950/75 text-amber-100',
    dot: 'bg-amber-400',
  },
  danger: {
    wrapper: 'bg-rose-950/80 text-rose-100',
    dot: 'bg-[#F87171]',
  },
}

export interface StatusBadgeProps {
  tone?: StatusTone
  pulse?: boolean
  children: ReactNode
  className?: string
}

export function StatusBadge({
  tone = 'neutral',
  pulse = false,
  children,
  className = '',
}: StatusBadgeProps) {
  const style = badgeToneClasses[tone]
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded-md px-2 py-1 text-xs leading-tight font-medium select-none ${style.wrapper} ${className}`.trim()}
    >
      <span
        aria-hidden="true"
        className={`inline-block size-1.5 shrink-0 rounded-full ${style.dot} ${pulse ? 'animate-pulse' : ''}`}
      />
      <span className="min-w-0 truncate">{children}</span>
    </span>
  )
}
