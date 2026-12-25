import type { CSSProperties } from 'react'
import type { HolidayThemeDecorationsProps } from '../../types'

const BULB_PALETTE = [
  { color: '#ef4444', glow: 'rgba(239, 68, 68, 0.7)' },
  { color: '#f5c451', glow: 'rgba(245, 196, 81, 0.75)' },
  { color: '#34d399', glow: 'rgba(52, 211, 153, 0.7)' },
  { color: '#93c5fd', glow: 'rgba(147, 197, 253, 0.7)' },
] as const

const LIGHT_BULBS = Array.from({ length: 16 }, (_, index) => {
  const tone = BULB_PALETTE[index % BULB_PALETTE.length]
  return {
    id: index,
    color: tone.color,
    glow: tone.glow,
    duration: `${2.2 + (index % 4) * 0.55}s`,
    delay: `${(index % 5) * 0.45}s`,
    desktopOnly: index % 2 === 1,
  }
})

const SNOWFLAKES = [
  { x: '4%', size: '4px', opacity: 0.45, dur: '14s', delay: '-2s', drift: '14px', desktopOnly: false },
  { x: '11%', size: '6px', opacity: 0.55, dur: '17s', delay: '-9s', drift: '-18px', desktopOnly: false },
  { x: '17%', size: '3px', opacity: 0.35, dur: '12s', delay: '-4s', drift: '12px', desktopOnly: true },
  { x: '23%', size: '5px', opacity: 0.5, dur: '16s', delay: '-11s', drift: '-14px', desktopOnly: false },
  { x: '29%', size: '4px', opacity: 0.4, dur: '15s', delay: '-6s', drift: '16px', desktopOnly: true },
  { x: '35%', size: '6px', opacity: 0.52, dur: '19s', delay: '-14s', drift: '-16px', desktopOnly: false },
  { x: '41%', size: '3px', opacity: 0.35, dur: '13s', delay: '-1s', drift: '10px', desktopOnly: true },
  { x: '48%', size: '5px', opacity: 0.48, dur: '16.5s', delay: '-8s', drift: '-15px', desktopOnly: false },
  { x: '54%', size: '4px', opacity: 0.42, dur: '14.5s', delay: '-12s', drift: '18px', desktopOnly: true },
  { x: '61%', size: '6px', opacity: 0.56, dur: '18s', delay: '-5s', drift: '-14px', desktopOnly: false },
  { x: '67%', size: '3px', opacity: 0.36, dur: '12.5s', delay: '-10s', drift: '12px', desktopOnly: true },
  { x: '73%', size: '5px', opacity: 0.48, dur: '15.5s', delay: '-3s', drift: '-18px', desktopOnly: false },
  { x: '79%', size: '4px', opacity: 0.4, dur: '14s', delay: '-7s', drift: '14px', desktopOnly: true },
  { x: '85%', size: '6px', opacity: 0.54, dur: '17.5s', delay: '-13s', drift: '-12px', desktopOnly: false },
  { x: '91%', size: '4px', opacity: 0.44, dur: '13.5s', delay: '-4.5s', drift: '15px', desktopOnly: false },
  { x: '96%', size: '5px', opacity: 0.46, dur: '16s', delay: '-9.5s', drift: '-16px', desktopOnly: true },
] as const

export default function ChristmasDecorations({ reducedEffects }: HolidayThemeDecorationsProps) {
  return (
    <>
      <div aria-hidden="true" className="christmas-lights-bar" data-testid="christmas-lights">
        <div className="christmas-lights-wire" />
        {LIGHT_BULBS.map((bulb) => (
          <span
            key={bulb.id}
            className={`christmas-bulb ${bulb.desktopOnly ? 'hidden sm:block' : 'block'}`}
            style={{
              '--bulb-color': bulb.color,
              '--bulb-glow': bulb.glow,
              '--bulb-dur': bulb.duration,
              '--bulb-delay': bulb.delay,
            } as CSSProperties}
          />
        ))}
      </div>
      {!reducedEffects ? (
        <div aria-hidden="true" className="christmas-snow-layer" data-testid="christmas-snow">
          {SNOWFLAKES.map((flake, index) => (
            <span
              key={index}
              className={`christmas-flake ${flake.desktopOnly ? 'hidden sm:block' : 'block'}`}
              style={{
                '--flake-x': flake.x,
                '--flake-size': flake.size,
                '--flake-opacity': flake.opacity,
                '--flake-dur': flake.dur,
                '--flake-delay': flake.delay,
                '--flake-drift': flake.drift,
              } as CSSProperties}
            />
          ))}
        </div>
      ) : null}
    </>
  )
}
