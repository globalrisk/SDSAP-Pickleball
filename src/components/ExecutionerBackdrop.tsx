import { useLeagueHolidayTheme } from '../features/holiday-theme/LeagueHolidayThemeContext'
import type { BackdropVariant } from '../lib/honorBackdropRenderer'
import type { HonorStage } from '../lib/rankingHonors'
import { HonorAnimation } from './HonorAnimation'

export function ExecutionerBackdrop({
  stage,
  fire,
  variant = 'hero',
}: {
  stage: HonorStage
  fire?: HonorStage | null
  variant?: BackdropVariant
}) {
  const { quietHonors } = useLeagueHolidayTheme()
  if (quietHonors) return null

  return (
    <div
      aria-hidden="true"
      data-executioner-animation={stage}
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <HonorAnimation portrait={{ kind: 'executioner', stage }} fire={fire} variant={variant} />
    </div>
  )
}
