import { useTranslation } from 'react-i18next'
import type { Ranked } from '../lib/ranked'

const colors = ['#fff3a7', '#ffbd40', '#ff802e', '#ff5324', '#ff3424']

export function RankedStreak({ ranked }: { ranked?: Ranked }) {
  const { i18n } = useTranslation()
  const arrows = ranked?.streakArrows ?? 0
  if (arrows === 0 || ranked?.periods?.at(-1)?.ended_at) return null

  return (
    <span
      role="img"
      aria-label={i18n.language.startsWith('vi') ? 'Đang có chuỗi thắng' : 'Win streak active'}
      className="inline-flex shrink-0 flex-col -space-y-[3px] align-middle drop-shadow-[0_0_3px_#ff741ca6]"
    >
      {colors.slice(0, arrows).map(color => (
        <span
          key={color}
          aria-hidden="true"
          className="block h-2 w-3.5"
          style={{ backgroundColor: color, clipPath: 'polygon(0 50%, 50% 0, 100% 50%, 100% 100%, 50% 50%, 0 100%)' }}
        />
      ))}
    </span>
  )
}
