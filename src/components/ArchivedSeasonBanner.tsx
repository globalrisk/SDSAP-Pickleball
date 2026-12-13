import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useSeason } from '../context/SeasonContext'
import { useLeague } from '../context/LeagueContext'

export function ArchivedSeasonBanner() {
  const { t } = useTranslation()
  const { selectedSeason, isSelectedSeasonActive } = useSeason()
  const { leaguePath } = useLeague()

  if (!selectedSeason || isSelectedSeasonActive) return null

  return (
    <div className="mb-4 rounded-xl border border-amber-400/35 bg-amber-950/40 px-4 py-3 text-sm text-amber-200">
      <p className="font-semibold text-amber-100">{t('season.archivedBannerTitle')}</p>
      <p className="mt-1">{t('season.archivedBannerMessage', { name: selectedSeason.name })}</p>
      <Link
        to={leaguePath(`/seasons/${selectedSeason.id}/recap`)}
        className="mt-2 inline-flex font-semibold text-amber-300 underline-offset-2 hover:text-amber-200 hover:underline"
      >
        {t('recap.bannerLink')}
      </Link>
    </div>
  )
}
