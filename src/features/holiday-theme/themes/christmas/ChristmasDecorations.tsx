import type { CSSProperties } from 'react'
import type { HolidayThemeDecorationsProps } from '../../types'

const CRYSTAL_FLAKES = [
  { x: '6%', size: 15, opacity: 0.72, dur: '15s', delay: '-2s', drift: '22px', desktopOnly: false },
  { x: '17%', size: 12, opacity: 0.58, dur: '18s', delay: '-10s', drift: '-20px', desktopOnly: false },
  { x: '27%', size: 17, opacity: 0.68, dur: '16.5s', delay: '-5s', drift: '18px', desktopOnly: true },
  { x: '38%', size: 13, opacity: 0.62, dur: '19s', delay: '-13s', drift: '-24px', desktopOnly: false },
  { x: '51%', size: 18, opacity: 0.75, dur: '17s', delay: '-7s', drift: '20px', desktopOnly: false },
  { x: '63%', size: 14, opacity: 0.6, dur: '15.5s', delay: '-3s', drift: '-18px', desktopOnly: true },
  { x: '74%', size: 16, opacity: 0.7, dur: '18.5s', delay: '-11s', drift: '24px', desktopOnly: false },
  { x: '86%', size: 13, opacity: 0.64, dur: '14.5s', delay: '-6s', drift: '-20px', desktopOnly: false },
  { x: '94%', size: 16, opacity: 0.68, dur: '17.5s', delay: '-9s', drift: '-16px', desktopOnly: true },
] as const

const SNOW_ORBS = [
  { x: '3%', size: '5px', opacity: 0.55, dur: '11s', delay: '-1s', drift: '14px', desktopOnly: false },
  { x: '13%', size: '7px', opacity: 0.65, dur: '13.5s', delay: '-7s', drift: '-16px', desktopOnly: false },
  { x: '22%', size: '4px', opacity: 0.48, dur: '10.5s', delay: '-4s', drift: '12px', desktopOnly: true },
  { x: '32%', size: '6px', opacity: 0.6, dur: '12.5s', delay: '-9s', drift: '-14px', desktopOnly: false },
  { x: '44%', size: '5px', opacity: 0.52, dur: '14s', delay: '-3s', drift: '18px', desktopOnly: true },
  { x: '56%', size: '7px', opacity: 0.64, dur: '13s', delay: '-8s', drift: '-15px', desktopOnly: false },
  { x: '68%', size: '4px', opacity: 0.5, dur: '11.5s', delay: '-5s', drift: '14px', desktopOnly: true },
  { x: '79%', size: '6px', opacity: 0.62, dur: '12s', delay: '-10s', drift: '-18px', desktopOnly: false },
  { x: '90%', size: '5px', opacity: 0.58, dur: '13.5s', delay: '-2.5s', drift: '14px', desktopOnly: false },
] as const

function SnowflakeCrystal({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M19.07 4.93L4.93 19.07" />
      <path d="M12 2l-2 2.5M12 2l2 2.5M12 22l-2-2.5M12 22l2-2.5M2 12l2.5-2M2 12l2.5 2M22 12l-2.5-2M22 12l-2.5 2" />
    </svg>
  )
}

export default function ChristmasDecorations({ reducedEffects }: HolidayThemeDecorationsProps) {
  if (reducedEffects) return null

  return (
    <div aria-hidden="true" className="christmas-snow-layer" data-testid="christmas-snow">
      {CRYSTAL_FLAKES.map((flake, index) => (
        <span
          key={`crystal-${index}`}
          className={`christmas-crystal ${flake.desktopOnly ? 'hidden sm:block' : 'block'}`}
          style={{
            '--flake-x': flake.x,
            '--flake-opacity': flake.opacity,
            '--flake-dur': flake.dur,
            '--flake-delay': flake.delay,
            '--flake-drift': flake.drift,
          } as CSSProperties}
        >
          <SnowflakeCrystal size={flake.size} />
        </span>
      ))}
      {SNOW_ORBS.map((orb, index) => (
        <span
          key={`orb-${index}`}
          className={`christmas-flake ${orb.desktopOnly ? 'hidden sm:block' : 'block'}`}
          style={{
            '--flake-x': orb.x,
            '--flake-size': orb.size,
            '--flake-opacity': orb.opacity,
            '--flake-dur': orb.dur,
            '--flake-delay': orb.delay,
            '--flake-drift': orb.drift,
          } as CSSProperties}
        />
      ))}
    </div>
  )
}
