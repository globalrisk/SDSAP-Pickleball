import type { ReactNode } from 'react'

export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

const badgeToneClasses: Record<StatusTone, { wrapper: string; dot: string }> = {
  neutral: {
    wrapper: 'border-[#64748B]/55 bg-[#19283D] text-[#B6C2D4]',
    dot: 'bg-[#94A3B8]',
  },
  info: {
    wrapper: 'border-sky-400/45 bg-sky-950/75 text-sky-100',
    dot: 'bg-sky-400',
  },
  success: {
    wrapper: 'border-[#34D399]/45 bg-emerald-950/75 text-emerald-100',
    dot: 'bg-[#34D399]',
  },
  warning: {
    wrapper: 'border-amber-400/50 bg-amber-950/75 text-amber-100',
    dot: 'bg-amber-400',
  },
  danger: {
    wrapper: 'border-[#F87171]/55 bg-rose-950/80 text-rose-100',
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
      className={`inline-flex max-w-full items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs leading-none font-semibold tracking-wide select-none ${style.wrapper} ${className}`.trim()}
    >
      <span
        aria-hidden="true"
        className={`inline-block size-1.5 shrink-0 rounded-full ${style.dot} ${pulse ? 'animate-pulse' : ''}`}
      />
      <span className="min-w-0 truncate">{children}</span>
    </span>
  )
}
