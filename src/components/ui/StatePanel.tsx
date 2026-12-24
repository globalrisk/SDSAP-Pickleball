import type { ReactNode } from 'react'
import { Card } from './Card'

export function LoadingPanel({ label }: { label: string }) {
  return (
    <Card tone="default" role="status" aria-live="polite" className="flex flex-col items-center justify-center gap-3 py-10 text-center">
      <div
        aria-hidden="true"
        className="size-8 animate-spin rounded-full border-3 border-[#263750] border-t-[#34D399]"
      />
      <p className="text-sm font-medium text-[#B6C2D4]">{label}</p>
    </Card>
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
      {description ? <p className="max-w-md text-sm text-[#B6C2D4]">{description}</p> : null}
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
  info: 'border-sky-400/45 bg-[#112238] text-sky-100',
  success: 'border-[#34D399]/50 bg-[#0D2726] text-emerald-100',
  warning: 'border-amber-400/50 bg-[#251E12] text-amber-100',
  danger: 'border-[#F87171]/55 bg-[#27151D] text-rose-100',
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
