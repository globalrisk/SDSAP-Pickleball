import { useTranslation } from 'react-i18next'
import { useSeason } from '../context/SeasonContext'

export function ArchivedSeasonBanner() {
  const { t } = useTranslation()
  const { activeSeason, setSelectedSeasonId, selectedSeason, isSelectedSeasonActive } = useSeason()

  if (!selectedSeason || isSelectedSeasonActive) return null

  return (
    <div className="mb-4 rounded-xl border border-amber-400/35 bg-amber-950/40 px-4 py-3 text-sm text-amber-200">
      <p className="font-semibold text-amber-100">{t('season.archivedBannerTitle')}</p>
      <p className="mt-1">{t('season.archivedBannerMessage', { name: selectedSeason.name })}</p>
      {activeSeason && <button className="min-h-11 font-bold underline" onClick={() => setSelectedSeasonId(activeSeason.id)}>{t("ux.active")} · {activeSeason.name}</button>}
    </div>
  )
}
