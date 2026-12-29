import { useId } from 'react'
import { Card } from '../../../../components/ui/Card'
import type { HolidayLoadingPanelProps, HolidayLoadingScreenProps } from '../../types'

function ChristmasLoaderEmblem({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const uid = useId().replace(/:/g, '')
  const arcId = `xmas-arc-${uid}`
  const wreathId = `xmas-wreath-${uid}`
  const isLarge = size === 'lg'

  return (
    <div
      aria-hidden="true"
      className={`relative flex shrink-0 items-center justify-center ${isLarge ? 'size-26 sm:size-30' : 'size-18 sm:size-20'}`}
    >
      {/* Warm cranberry + starlight holiday halo */}
      <div
        className="ds-loading-core-glow pointer-events-none absolute -inset-3.5 rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(246, 201, 86, 0.28) 0%, rgba(220, 38, 38, 0.22) 45%, transparent 74%)',
        }}
      />

      <svg
        className="absolute inset-0 h-full w-full overflow-visible"
        viewBox="0 0 104 104"
        fill="none"
      >
        <defs>
          <linearGradient id={arcId} x1="10" y1="10" x2="94" y2="94" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ef4444" />
            <stop offset="50%" stopColor="#f6c956" />
            <stop offset="100%" stopColor="#fef08a" stopOpacity="0.2" />
          </linearGradient>
          <linearGradient id={wreathId} x1="52" y1="6" x2="52" y2="98" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fef08a" stopOpacity="0.72" />
            <stop offset="50%" stopColor="#f6c956" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#dc2626" stopOpacity="0.55" />
          </linearGradient>
        </defs>

        {/* Slowly rotating golden snowflake & star compass ring */}
        <g className="ds-loading-orbit-slow">
          <circle
            cx="52"
            cy="52"
            r="46"
            stroke={`url(#${wreathId})`}
            strokeWidth="1.1"
            strokeDasharray="4 7"
          />
          {/* 4-point holiday stars at cardinal points */}
          <path d="M52 1.5L53.4 5.2L57 6.5L53.4 7.8L52 11.5L50.6 7.8L47 6.5L50.6 5.2Z" fill="#fef08a" opacity="0.92" />
          <path d="M52 92.5L53.2 95.8L56.5 97L53.2 98.2L52 101.5L50.8 98.2L47.5 97L50.8 95.8Z" fill="#f6c956" opacity="0.75" />
          <circle cx="6.5" cy="52" r="2.2" fill="#ef4444" opacity="0.9" />
          <circle cx="97.5" cy="52" r="2.2" fill="#22c55e" opacity="0.9" />
        </g>

        {/* Evergreen wreath track */}
        <circle
          cx="52"
          cy="52"
          r="37"
          stroke="#28493b"
          strokeWidth="3"
        />

        {/* Sweeping crimson-gold garland arc */}
        <g className="ds-loading-orbit">
          <circle
            cx="52"
            cy="52"
            r="37"
            stroke={`url(#${arcId})`}
            strokeWidth="3.25"
            strokeLinecap="round"
            strokeDasharray="78 156"
          />
          <circle cx="52" cy="15" r="2.6" fill="#fef08a" />
        </g>
      </svg>

      {/* Center festive ornament crest with Santa hat */}
      <span
        className={`relative inline-flex items-center justify-center rounded-full bg-gradient-to-b from-[#fef08a] via-[#f6c956] to-[#9a6b24] p-[2px] shadow-[0_6px_20px_rgba(0,0,0,0.7)] ${
          isLarge ? 'size-13 sm:size-14' : 'size-9.5 sm:size-10'
        }`}
      >
        <span className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-b from-[#1e4d3a] via-[#133226] to-[#2d0d16]">
          {/* Snowflake-inspired pickleball emblem */}
          <svg
            className={isLarge ? 'size-6.5 text-[#fef08a]' : 'size-4.5 text-[#fef08a]'}
            viewBox="0 0 24 24"
            fill="none"
          >
            <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.5" opacity="0.9" />
            <path
              d="M12 5.5v13M6.4 8.75l11.2 6.5M17.6 8.75l-11.2 6.5"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
              opacity="0.88"
            />
            <circle cx="12" cy="12" r="2" fill="#ef4444" stroke="#fef08a" strokeWidth="0.9" />
          </svg>
        </span>

        {/* Perched Santa hat */}
        <svg
          viewBox="0 0 36 28"
          className={`pointer-events-none absolute -rotate-12 drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)] ${
            isLarge ? '-top-3.5 -left-2.5 h-7 w-9' : '-top-2.5 -left-2 h-5 w-6.5'
          }`}
        >
          <path
            d="M5 20C7.5 10 15.5 3.5 24.5 5.2c3.2.6 5.2 2.8 5.6 5.8-4.2-1.2-7.4.3-8.4 3.4L26 20H5z"
            fill="#DC2626"
            stroke="#991B1B"
            strokeWidth="1"
          />
          <rect x="3" y="18.2" width="23.5" height="5.4" rx="2.7" fill="#F8FAFC" />
          <circle cx="30.6" cy="12" r="3.2" fill="#F8FAFC" />
        </svg>
      </span>
    </div>
  )
}

function ChristmasProgressRail({ className = 'w-40' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`relative h-[4px] overflow-hidden rounded-full bg-[#1f0d13] ring-1 ring-[#f6c956]/40 ${className}`}
    >
      <div
        className="ds-loading-sweep h-full w-2/5 rounded-full"
        style={{
          background:
            'repeating-linear-gradient(-55deg, #ef4444 0px, #ef4444 6px, #fef08a 6px, #fef08a 11px, #16a34a 11px, #16a34a 17px, #f8fafc 17px, #f8fafc 21px)',
          boxShadow: '0 0 12px rgba(246, 201, 86, 0.55)',
        }}
      />
    </div>
  )
}

const SPLASH_LIGHTS = [
  { left: '10%', color: '#ef4444', glow: 'rgba(239,68,68,0.85)', delay: '0s' },
  { left: '26%', color: '#facc15', glow: 'rgba(250,204,21,0.9)', delay: '0.5s' },
  { left: '42%', color: '#22c55e', glow: 'rgba(34,197,94,0.85)', delay: '1.0s' },
  { left: '58%', color: '#60a5fa', glow: 'rgba(96,165,250,0.85)', delay: '0.3s' },
  { left: '74%', color: '#ef4444', glow: 'rgba(239,68,68,0.85)', delay: '0.8s' },
  { left: '90%', color: '#facc15', glow: 'rgba(250,204,21,0.9)', delay: '1.2s' },
] as const

export function ChristmasLoadingPanel({ label }: HolidayLoadingPanelProps) {
  return (
    <Card
      tone="elevated"
      role="status"
      aria-live="polite"
      data-holiday-loading="christmas-panel"
      className="christmas-loading-panel relative flex flex-col items-center justify-center gap-4 overflow-hidden border-[#f6c956]/45 px-5 py-11 text-center sm:py-13"
    >
      {/* Candy-cane top accent strip */}
      <span
        aria-hidden="true"
        className="christmas-candy-stripe pointer-events-none absolute inset-x-0 top-0"
      />
      <ChristmasLoaderEmblem size="md" />
      <div className="relative flex flex-col items-center gap-2.5">
        <p className="font-[var(--font-display)] text-xs font-bold tracking-[0.16em] text-[#fef08a] uppercase sm:text-sm">
          {label}
        </p>
        <ChristmasProgressRail className="w-36 sm:w-44" />
      </div>
    </Card>
  )
}

export function ChristmasLoadingScreen({
  label,
  title = 'SDSAP Pickleball',
}: HolidayLoadingScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-holiday-loading="christmas-screen"
      className="christmas-loading-canvas relative flex min-h-dvh w-full flex-col items-center justify-center overflow-hidden px-5 py-12 text-[#fdfaf5]"
    >
      {/* Draped top fairy-light garland */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-6">
        <svg viewBox="0 0 1000 22" preserveAspectRatio="none" className="h-5 w-full">
          <path
            d="M0 4 Q 125 18 250 5 T 500 5 T 750 5 T 1000 4"
            fill="none"
            stroke="#567d69"
            strokeWidth="1.5"
            opacity="0.7"
          />
        </svg>
        {SPLASH_LIGHTS.map((bulb) => (
          <span
            key={bulb.left}
            className="christmas-garland-bulb"
            style={
              {
                left: bulb.left,
                top: '8px',
                '--bulb-color': bulb.color,
                '--bulb-glow': bulb.glow,
                '--bulb-dur': '2.6s',
                '--bulb-delay': bulb.delay,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      <div className="relative flex w-full max-w-xs flex-col items-center gap-6 text-center">
        <ChristmasLoaderEmblem size="lg" />

        <div className="flex flex-col items-center gap-2">
          <p
            className="font-[var(--font-display)] text-lg font-bold tracking-[0.16em] uppercase sm:text-xl"
            style={{
              background: 'linear-gradient(95deg, #fffdf7 0%, #fde68a 68%, #fca5a5 100%)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
            }}
          >
            {title}
          </p>
          {/* Holly berries & gold branches divider */}
          <div aria-hidden="true" className="flex items-center gap-2">
            <span className="h-px w-8 bg-gradient-to-r from-transparent to-[#f6c956]/70" />
            <span className="inline-flex items-center gap-1">
              <span className="size-1.5 rounded-full bg-[#22c55e]" />
              <span className="size-2 rounded-full bg-[#ef4444] shadow-[0_0_6px_rgba(239,68,68,0.85)]" />
              <span className="size-1.5 rounded-full bg-[#22c55e]" />
            </span>
            <span className="h-px w-8 bg-gradient-to-l from-transparent to-[#f6c956]/70" />
          </div>
        </div>

        <div className="flex flex-col items-center gap-2.5">
          <ChristmasProgressRail className="w-44 sm:w-52" />
          <p className="text-xs font-semibold tracking-[0.18em] text-[#e5dcd2] uppercase">
            {label}
          </p>
        </div>
      </div>
    </div>
  )
}
