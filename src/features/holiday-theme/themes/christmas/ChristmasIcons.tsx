import type { CSSProperties, ReactNode } from 'react'
import type { HolidayThemeNavIconProps } from '../../types'

/**
 * Custom festive SVG icons for the Christmas theme.
 * Designed at 24x24 viewBox so they stay crisp in both the mobile bottom nav bar and desktop/More menus.
 */
export function renderChristmasNavIcon({
  slot,
  active = false,
  className = 'h-6 w-6',
}: HolidayThemeNavIconProps): ReactNode | null {
  const glowClass = active
    ? 'drop-shadow-[0_0_8px_rgba(250,204,21,0.75)] scale-110 transition-transform duration-150'
    : 'opacity-90 transition-transform duration-150'
  const svgClass = `${className} ${glowClass}`

  switch (slot) {
    case '/':
      // Snow-capped cozy Christmas cabin with warm golden glowing window
      return (
        <svg className={svgClass} viewBox="0 0 24 24" fill="none" aria-hidden="true" data-holiday-icon="christmas-home">
          {/* Chimney */}
          <rect x="15.5" y="4.5" width="2.8" height="4.5" rx="0.6" fill="#991B1B" />
          <path d="M15 4.8h3.8" stroke="#F8FAFC" strokeWidth="1.5" strokeLinecap="round" />
          {/* Cabin walls */}
          <rect x="5" y="11" width="14" height="9.5" rx="1.5" fill="#7F1D1D" stroke="#F5C451" strokeWidth="1.2" />
          {/* Crimson pitched roof */}
          <path d="M2.5 12L12 4l9.5 8" stroke="#DC2626" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          {/* Fluffy white snow cap on roof */}
          <path d="M3 11.2L12 3.8l9 7.4" stroke="#F8FAFC" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          {/* Warm glowing golden window & door */}
          <rect x="9.5" y="13.5" width="5" height="7" rx="1" fill="#FDE68A" stroke="#F59E0B" strokeWidth="0.9" />
          <path d="M12 13.5v7M9.5 16.5h5" stroke="#B45309" strokeWidth="0.9" />
          {/* Star peak */}
          <circle cx="12" cy="3.5" r="1.2" fill="#FDE047" />
        </svg>
      )

    case '/live':
      // Golden jingle bells tied with bright holly red bow & evergreen leaves
      return (
        <svg className={svgClass} viewBox="0 0 24 24" fill="none" aria-hidden="true" data-holiday-icon="christmas-live">
          {/* Holly leaves */}
          <path d="M12 6.5c-2.2-2.2-5-2-6.2-.8 1.2 1.6 3.2 2.4 6.2 1.8z" fill="#16A34A" />
          <path d="M12 6.5c2.2-2.2 5-2 6.2-.8-1.2 1.6-3.2 2.4-6.2 1.8z" fill="#15803D" />
          {/* Left golden bell */}
          <path
            d="M8.5 7.8c-2.3.9-3.6 3.4-4 6.2-.1.8.4 1.5 1.2 1.8l4.7 1.6c.8.3 1.6-.1 1.9-.9l1.2-4.8c.3-1.8-.9-3.9-2.8-4.2-.8-.1-1.5 0-2.2.3z"
            fill="#F5C451"
            stroke="#FEF08A"
            strokeWidth="0.9"
          />
          <circle cx="7.4" cy="17.6" r="1.35" fill="#B45309" />
          {/* Right golden bell */}
          <path
            d="M15.5 7.8c2.3.9 3.6 3.4 4 6.2.1.8-.4 1.5-1.2 1.8l-4.7 1.6c-.8.3-1.6-.1-1.9-.9l-1.2-4.8c-.3-1.8.9-3.9 2.8-4.2.8-.1 1.5 0 2.2.3z"
            fill="#FACC15"
            stroke="#FEF9C3"
            strokeWidth="0.9"
          />
          <circle cx="16.6" cy="17.6" r="1.35" fill="#B45309" />
          {/* Crimson bow */}
          <path d="M12 6.8c-1.8-1.5-3.6-1.4-4.1-.3-.5 1 .9 2 4.1 1.4 3.2.6 4.6-.4 4.1-1.4-.5-1.1-2.3-1.2-4.1.3z" fill="#EF4444" />
          <circle cx="12" cy="7.2" r="1.5" fill="#DC2626" stroke="#FCA5A5" strokeWidth="0.6" />
          {/* Sound sparkles when active */}
          <path d="M3 10.5l1.2.4M21 10.5l-1.2.4" stroke="#FDE047" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      )

    case '/matches':
      // Crossed red & white candy canes tied with a golden holiday ribbon
      return (
        <svg className={svgClass} viewBox="0 0 24 24" fill="none" aria-hidden="true" data-holiday-icon="christmas-matches">
          {/* Left candy cane (tilted right) */}
          <path
            d="M7.2 7.5a2.6 2.6 0 0 1 4.6-1.6l5.6 13.3"
            stroke="#F8FAFC"
            strokeWidth="3.1"
            strokeLinecap="round"
          />
          <path
            d="M7.2 7.5a2.6 2.6 0 0 1 4.6-1.6l5.6 13.3"
            stroke="#EF4444"
            strokeWidth="3.1"
            strokeLinecap="round"
            strokeDasharray="2.3 2.5"
          />
          {/* Right candy cane (tilted left) */}
          <path
            d="M16.8 7.5a2.6 2.6 0 0 0-4.6-1.6L6.6 19.2"
            stroke="#F8FAFC"
            strokeWidth="3.1"
            strokeLinecap="round"
          />
          <path
            d="M16.8 7.5a2.6 2.6 0 0 0-4.6-1.6L6.6 19.2"
            stroke="#DC2626"
            strokeWidth="3.1"
            strokeLinecap="round"
            strokeDasharray="2.3 2.5"
          />
          {/* Center golden ribbon & holly */}
          <circle cx="12" cy="12.5" r="2.2" fill="#F5C451" stroke="#FEF08A" strokeWidth="0.8" />
          <path d="M12 12.5l-2.6 2.2M12 12.5l2.6 2.2" stroke="#FACC15" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      )

    case '/standings':
    case '/rankings':
      // Decorated evergreen Christmas tree with golden star topper & colorful baubles
      return (
        <svg className={svgClass} viewBox="0 0 24 24" fill="none" aria-hidden="true" data-holiday-icon="christmas-standings">
          {/* Trunk */}
          <rect x="10.2" y="18.2" width="3.6" height="3.3" rx="0.6" fill="#92400E" />
          {/* Three layered evergreen tiers */}
          <path d="M12 10.5L4.5 18.8h15L12 10.5z" fill="#15803D" stroke="#4ADE80" strokeWidth="0.7" strokeLinejoin="round" />
          <path d="M12 7.5L6.2 14.5h11.6L12 7.5z" fill="#16A34A" stroke="#86EFAC" strokeWidth="0.7" strokeLinejoin="round" />
          <path d="M12 4.8L8 10.6h8L12 4.8z" fill="#22C55E" stroke="#BBF7D0" strokeWidth="0.7" strokeLinejoin="round" />
          {/* Golden star topper */}
          <path d="M12 1.4l.9 1.9 2.1.3-1.5 1.4.4 2.1L12 6.1l-1.9 1 .4-2.1L9 3.6l2.1-.3L12 1.4z" fill="#FDE047" />
          {/* Festive baubles */}
          <circle cx="10.2" cy="12.6" r="1.15" fill="#EF4444" />
          <circle cx="14.2" cy="11.8" r="1.05" fill="#FACC15" />
          <circle cx="8.6" cy="16.8" r="1.15" fill="#FACC15" />
          <circle cx="12.5" cy="16.2" r="1.2" fill="#EF4444" />
          <circle cx="15.5" cy="17.1" r="1.05" fill="#60A5FA" />
        </svg>
      )

    case 'more':
      // Wrapped crimson Christmas gift box with shimmering gold ribbon bow
      return (
        <svg className={svgClass} viewBox="0 0 24 24" fill="none" aria-hidden="true" data-holiday-icon="christmas-more">
          {/* Box body */}
          <rect x="4.5" y="10.5" width="15" height="10" rx="1.8" fill="#B91C1C" stroke="#FCA5A5" strokeWidth="0.8" />
          {/* Box lid */}
          <rect x="3.5" y="7.5" width="17" height="3.6" rx="1.2" fill="#DC2626" stroke="#FECACA" strokeWidth="0.8" />
          {/* Gold ribbons */}
          <rect x="10.6" y="7.5" width="2.8" height="13" fill="#F5C451" />
          <rect x="4.5" y="14.2" width="15" height="2.4" fill="#F5C451" />
          {/* Bow loops on top */}
          <path
            d="M12 7.5C10.5 4.2 7.2 4.3 7.5 6.4c.2 1.2 2.2 1.3 4.5 1.1zm0 0c1.5-3.3 4.8-3.2 4.5-1.1-.2 1.2-2.2 1.3-4.5 1.1z"
            fill="#FDE047"
            stroke="#F59E0B"
            strokeWidth="0.8"
          />
        </svg>
      )

    case '/bets':
      // Festive Christmas Stocking stuffed with holiday cheer
      return (
        <svg className={svgClass} viewBox="0 0 24 24" fill="none" aria-hidden="true" data-holiday-icon="christmas-bets">
          {/* Stocking body */}
          <path
            d="M8.5 7h7v6.6c0 1.4-.5 2.7-1.6 3.5l-2.8 2.2c-1.7 1.3-4.1.9-5.2-.8-1-1.5-.5-3.6 1-4.6l1.6-1.1V7z"
            fill="#DC2626"
            stroke="#FCA5A5"
            strokeWidth="0.9"
          />
          {/* Gold toe/heel accent */}
          <path d="M8.5 13.2a2.5 2.5 0 0 1 2.2 3.6" stroke="#F5C451" strokeWidth="1.6" strokeLinecap="round" />
          {/* White fluffy cuff */}
          <rect x="7.2" y="4" width="9.6" height="3.6" rx="1.6" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="0.7" />
          {/* Little candy sticking out */}
          <circle cx="14.2" cy="4" r="1.2" fill="#22C55E" />
        </svg>
      )

    case '/account':
      // Santa hat icon for player profile
      return (
        <svg className={svgClass} viewBox="0 0 24 24" fill="none" aria-hidden="true" data-holiday-icon="christmas-account">
          <path d="M4.5 16.5C5.5 9.5 10.5 5 16.5 6c1.8.3 3 1.7 3.2 3.5-2.6-.7-4.5.3-5.2 2.2l4.8 4.8H4.5z" fill="#DC2626" />
          <rect x="3.5" y="15.5" width="15.5" height="3.8" rx="1.9" fill="#F8FAFC" />
          <circle cx="19.6" cy="10.2" r="2.1" fill="#F8FAFC" />
        </svg>
      )

    default:
      return null
  }
}

/**
 * Playful angled Santa hat perched over the league logo in the sticky header.
 */
export function ChristmasLogoAccessory() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 36 28"
      className="pointer-events-none absolute -top-2.5 -left-2 z-10 h-6 w-8 -rotate-12 drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]"
      data-testid="christmas-logo-hat"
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
  )
}

/**
 * Mini Santa hat accessory placed atop highlighted player avatars.
 */
export function ChristmasAvatarAccessory({ size = 'sm' }: { size?: 'sm' | 'md' }) {
  const dimensions = size === 'md' ? '-top-3 -right-2 h-6 w-7' : '-top-2.5 -right-1.5 h-5 w-6'
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 36 28"
      className={`pointer-events-none absolute z-10 rotate-12 drop-shadow-[0_2px_3px_rgba(0,0,0,0.75)] ${dimensions}`}
      data-testid="christmas-avatar-hat"
    >
      <path
        d="M5 20C7.5 10 15.5 3.5 24.5 5.2c3.2.6 5.2 2.8 5.6 5.8-4.2-1.2-7.4.3-8.4 3.4L26 20H5z"
        fill="#DC2626"
      />
      <rect x="3" y="18.2" width="23.5" height="5.4" rx="2.7" fill="#F8FAFC" />
      <circle cx="30.6" cy="12" r="3.2" fill="#F8FAFC" />
    </svg>
  )
}

const HEADER_BULBS = [
  { left: '4%', top: 7, color: '#ef4444', glow: 'rgba(239,68,68,0.85)', dur: '2.4s', delay: '0s', desktopOnly: false },
  { left: '11%', top: 10, color: '#facc15', glow: 'rgba(250,204,21,0.9)', dur: '2.9s', delay: '0.5s', desktopOnly: false },
  { left: '18%', top: 8, color: '#22c55e', glow: 'rgba(34,197,94,0.85)', dur: '2.6s', delay: '1.1s', desktopOnly: true },
  { left: '25%', top: 6, color: '#60a5fa', glow: 'rgba(96,165,250,0.85)', dur: '3.1s', delay: '0.3s', desktopOnly: false },
  { left: '33%', top: 10, color: '#ef4444', glow: 'rgba(239,68,68,0.85)', dur: '2.5s', delay: '0.9s', desktopOnly: false },
  { left: '41%', top: 7, color: '#facc15', glow: 'rgba(250,204,21,0.9)', dur: '2.8s', delay: '1.4s', desktopOnly: true },
  { left: '49%', top: 9, color: '#22c55e', glow: 'rgba(34,197,94,0.85)', dur: '2.3s', delay: '0.2s', desktopOnly: false },
  { left: '57%', top: 10, color: '#ef4444', glow: 'rgba(239,68,68,0.85)', dur: '3.0s', delay: '0.8s', desktopOnly: true },
  { left: '64%', top: 7, color: '#facc15', glow: 'rgba(250,204,21,0.9)', dur: '2.6s', delay: '1.3s', desktopOnly: false },
  { left: '72%', top: 10, color: '#60a5fa', glow: 'rgba(96,165,250,0.85)', dur: '2.4s', delay: '0.4s', desktopOnly: false },
  { left: '80%', top: 7, color: '#22c55e', glow: 'rgba(34,197,94,0.85)', dur: '2.9s', delay: '1.0s', desktopOnly: true },
  { left: '87%', top: 9, color: '#ef4444', glow: 'rgba(239,68,68,0.85)', dur: '2.5s', delay: '0.6s', desktopOnly: false },
  { left: '95%', top: 7, color: '#facc15', glow: 'rgba(250,204,21,0.9)', dur: '2.7s', delay: '1.2s', desktopOnly: false },
] as const

/**
 * Draped twinkling Christmas string lights hanging right below the sticky header,
 * so they remain unmistakably visible on both phones (below notches) and desktop.
 */
export function ChristmasHeaderTrim() {
  return (
    <div
      aria-hidden="true"
      className="christmas-header-garland"
      data-testid="christmas-lights"
    >
      <svg
        viewBox="0 0 600 18"
        preserveAspectRatio="none"
        className="christmas-garland-svg"
      >
        <path
          d="M0 2 Q75 13 150 3 T300 3 T450 3 T600 3"
          fill="none"
          stroke="rgba(34, 197, 94, 0.55)"
          strokeWidth="2.4"
        />
        <path
          d="M0 2 Q75 13 150 3 T300 3 T450 3 T600 3"
          fill="none"
          stroke="rgba(245, 196, 81, 0.55)"
          strokeWidth="1"
          strokeDasharray="6 8"
        />
      </svg>
      {HEADER_BULBS.map((bulb, index) => (
        <span
          key={index}
          className={`christmas-garland-bulb ${bulb.desktopOnly ? 'hidden sm:block' : 'block'}`}
          style={{
            left: bulb.left,
            top: `${bulb.top}px`,
            '--bulb-color': bulb.color,
            '--bulb-glow': bulb.glow,
            '--bulb-dur': bulb.dur,
            '--bulb-delay': bulb.delay,
          } as CSSProperties}
        />
      ))}
    </div>
  )
}

/**
 * Frosted snowy trim + candy-cane crimson/gold accent line along the top edge of the mobile bottom nav bar.
 */
export function ChristmasBottomNavTrim() {
  return (
    <div aria-hidden="true" className="christmas-bottom-trim" data-testid="christmas-bottom-trim">
      <div className="christmas-candy-stripe" />
      <svg
        viewBox="0 0 400 10"
        preserveAspectRatio="none"
        className="christmas-snow-caps"
      >
        <path
          d="M0 0 H400 V2 C382 2 376 7 360 7 C344 7 338 2 320 2 C300 2 292 8 274 8 C256 8 250 2 232 2 C214 2 206 7 190 7 C174 7 166 2 148 2 C130 2 122 8 104 8 C86 8 78 2 60 2 C42 2 34 7 18 7 C8 7 4 3 0 2 Z"
          fill="rgba(248, 250, 252, 0.22)"
        />
      </svg>
    </div>
  )
}
