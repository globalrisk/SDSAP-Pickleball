import { Card } from '../../../../components/ui/Card'
import type { HolidayLoadingPanelProps, HolidayLoadingScreenProps } from '../../types'

function MinimalistSpinner({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const dimensions = size === 'lg' ? 'size-8' : 'size-6'
  return (
    <svg
      aria-hidden="true"
      className={`minimalist-spinner shrink-0 ${dimensions}`}
      viewBox="0 0 24 24"
      fill="none"
    >
      <circle
        cx="12"
        cy="12"
        r="9.5"
        stroke="var(--color-ds-border-subtle, #232833)"
        strokeWidth="2.25"
      />
      <path
        d="M12 2.5a9.5 9.5 0 0 1 9.5 9.5"
        stroke="var(--color-ds-accent, #22c55e)"
        strokeWidth="2.25"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function MinimalistLoadingPanel({ label }: HolidayLoadingPanelProps) {
  return (
    <Card
      tone="default"
      role="status"
      aria-live="polite"
      data-holiday-loading="minimalist-panel"
      className="flex flex-col items-center justify-center gap-3 px-5 py-10 text-center"
    >
      <MinimalistSpinner size="md" />
      <p className="text-sm font-medium text-ds-muted">{label}</p>
    </Card>
  )
}

export function MinimalistLoadingScreen({
  label,
  title = 'SDSAP Pickleball',
}: HolidayLoadingScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-holiday-loading="minimalist-screen"
      className="minimalist-loading-canvas flex min-h-dvh w-full flex-col items-center justify-center gap-3 px-5 py-12 text-center text-[#f1f3f5]"
    >
      <MinimalistSpinner size="lg" />
      <p className="text-base font-semibold tracking-tight text-[#f1f3f5]">{title}</p>
      <p className="text-xs font-medium text-[#8b94a5]">{label}</p>
    </div>
  )
}
