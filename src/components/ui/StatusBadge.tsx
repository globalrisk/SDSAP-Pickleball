import type { ReactNode } from 'react'

export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

const badgeToneClasses: Record<StatusTone, { wrapper: string; dot: string }> = {
  neutral: {
    wrapper: 'border border-ds-border-subtle bg-ds-elevated/90 text-ds-muted',
    dot: 'bg-ds-border',
  },
  info: {
    wrapper: 'border border-sky-400/30 bg-sky-950/75 text-sky-100',
    dot: 'bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.6)]',
  },
  success: {
    wrapper: 'border border-ds-accent/35 bg-emerald-950/75 text-emerald-100',
    dot: 'bg-ds-accent shadow-[0_0_6px_rgba(46,229,165,0.65)]',
  },
  warning: {
    wrapper: 'border border-ds-gold/45 bg-amber-950/75 text-amber-100',
    dot: 'bg-ds-gold shadow-[0_0_6px_rgba(200,170,110,0.65)]',
  },
  danger: {
    wrapper: 'border border-rose-400/35 bg-rose-950/80 text-rose-100',
    dot: 'bg-[#F87171] shadow-[0_0_6px_rgba(248,113,113,0.65)]',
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
      className={`inline-flex max-w-full items-center gap-1.5 rounded-md px-2 py-1 text-xs leading-tight font-semibold select-none ${style.wrapper} ${className}`.trim()}
    >
      <span
        aria-hidden="true"
        className={`inline-block size-1.5 shrink-0 rounded-full ${style.dot} ${pulse ? 'animate-pulse' : ''}`}
      />
      <span className="min-w-0 truncate">{children}</span>
    </span>
  )
}
