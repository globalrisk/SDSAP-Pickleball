import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ErrorState, PageHeader, SetupBanner } from '../components/Layout'
import { SeasonRecapCard } from '../components/SeasonRecapCard'
import { PersonalTournamentCard } from '../components/PersonalTournamentCard'
import { useSeasonRecap } from '../hooks/useSeasonRecap'
import { useLeague } from '../context/LeagueContext'

export function SeasonRecapPage() {
  const { seasonId } = useParams<{ seasonId: string }>()
  const { t } = useTranslation()
  const { leaguePath } = useLeague()
  const { data: recap, isError, error, isLoading } = useSeasonRecap(seasonId)

  if (isError) return <ErrorState message={(error as Error).message} />

  if (isLoading || !recap) {
    return (
      <div>
        <SetupBanner />
        <PageHeader title={t('recap.title')} />
        <p className="text-sm text-slate-400">{t('common.loading')}</p>
      </div>
    )
  }

  return (
    <div>
      <SetupBanner />
      <div className="mb-4">
        <Link to={leaguePath()} className="text-sm font-medium text-emerald-300 hover:text-emerald-200 hover:underline">
          ← {t('recap.backHome')}
        </Link>
      </div>
      <PageHeader
        title={t('recap.title')}
        subtitle={recap.mixer ? t('mixerResults.dashboard', { players: recap.mixer.playerCount }) : t('recap.subtitle', { season: recap.seasonName })}
      />

      <PersonalTournamentCard seasonId={seasonId} />
      <SeasonRecapCard recap={recap} />
    </div>
  )
}
