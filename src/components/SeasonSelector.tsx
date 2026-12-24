import { Select } from './Select'
import { useTranslation } from 'react-i18next'
import { useSeason } from '../context/SeasonContext'

export function SeasonSelector() {
  const { t } = useTranslation()
  const { seasons, selectedSeason, setSelectedSeasonId, isLoading } = useSeason()

  if (isLoading || seasons.length === 0) return null

  return (
    <label className="flex min-w-0 flex-1 items-center gap-2 lg:flex-none">
      <span className="sr-only">{t('season.label')}</span>
      <Select
        value={selectedSeason?.id ?? ''}
        onValueChange={(value) => setSelectedSeasonId(value)}
        className="min-h-11 w-full min-w-0 truncate text-xs font-semibold sm:text-sm lg:w-auto lg:max-w-[12rem]"
        aria-label={t('season.label')}
      >
        {seasons.map((season) => (
          <option key={season.id} value={season.id}>
            {season.name}
            {season.status === 'archived' ? ` (${t('season.archived')})` : ` (${t('ux.active')})`}
          </option>
        ))}
      </Select>
    </label>
  )
}
