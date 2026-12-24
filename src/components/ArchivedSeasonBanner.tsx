import { useTranslation } from 'react-i18next'
import { useSeason } from '../context/SeasonContext'
import { Button, NoticeBanner, StatusBadge } from './ui'

export function ArchivedSeasonBanner() {
  const { t } = useTranslation()
  const { activeSeason, setSelectedSeasonId, selectedSeason, isSelectedSeasonActive } = useSeason()

  if (!selectedSeason || isSelectedSeasonActive) return null

  return (
    <NoticeBanner
      tone="warning"
      className="mb-6"
      title={
        <span className="inline-flex flex-wrap items-center gap-2">
          <StatusBadge tone="warning">{t('season.archived')}</StatusBadge>
          <span>{t('season.archivedBannerTitle')}</span>
        </span>
      }
      action={
        activeSeason ? (
          <Button
            variant="secondary"
            size="md"
            onClick={() => setSelectedSeasonId(activeSeason.id)}
            className="w-full sm:w-auto"
          >
            {t('ux.active')} · {activeSeason.name}
          </Button>
        ) : null
      }
    >
      {t('season.archivedBannerMessage', { name: selectedSeason.name })}
    </NoticeBanner>
  )
}
