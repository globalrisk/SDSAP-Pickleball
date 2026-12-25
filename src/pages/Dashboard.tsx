import { useTranslation } from 'react-i18next'
import { PersonalTournamentCard } from '../components/PersonalTournamentCard'
import { ArchivedSeasonBanner } from '../components/ArchivedSeasonBanner'
import { ErrorState, SetupBanner } from '../components/Layout'
import { ButtonLink, Card, StatusBadge } from '../components/ui'
import { useSeason } from '../context/SeasonContext'
import { useMatches } from '../hooks/useMatches'
import { useTeamsWithPlayers } from '../hooks/useTeams'
import { useTournamentRealtime } from '../hooks/useTournamentRealtime'
import { useLeague } from '../context/LeagueContext'
import { useAuth } from '../context/AuthContext'

export function Dashboard() {
  const { t } = useTranslation()
  const { league, leaguePath } = useLeague()
  const { isAdmin } = useAuth()
  const { selectedSeason, isSelectedSeasonActive, isError, error } = useSeason()
  const matches = useMatches()
  const teams = useTeamsWithPlayers()
  useTournamentRealtime(isSelectedSeasonActive ? selectedSeason?.id : undefined)
  const canManage = isAdmin && league.status === 'active'
  const needsSchedule = isSelectedSeasonActive && matches.isSuccess && matches.data.length === 0
  const schedulePath = selectedSeason?.format === 'mixer' || (teams.data?.length ?? 0) < 2
    ? '/setup?section=teams' : '/matches#create-fixtures'

  return (
    <div className="space-y-6">
      <h1 tabIndex={-1} className="sr-only">{selectedSeason?.name ?? t('dashboard.title')}</h1>
      <SetupBanner />
      <ArchivedSeasonBanner />
      {isError ? (
        <ErrorState message={error?.message ?? t('error.title')} />
      ) : (
        <div className="mx-auto max-w-2xl">
          <PersonalTournamentCard key={selectedSeason?.id} />
        </div>
      )}
      {canManage ? (
        <Card as="section" tone="elevated" className="space-y-3" aria-label={t('nav.manage')}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <StatusBadge tone="neutral">{t('nav.manage')}</StatusBadge>
              <p className="text-sm text-[#B6C2D4]">{selectedSeason?.name ?? league.name}</p>
            </div>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              <ButtonLink
                variant="secondary"
                size="md"
                showArrow
                to={leaguePath(needsSchedule ? schedulePath : isSelectedSeasonActive ? '/live' : '/setup')}
                className="flex-1 sm:flex-none"
              >
                {t(needsSchedule ? 'live.createSchedule' : isSelectedSeasonActive ? 'dashboard.liveMode' : 'setup.title')}
              </ButtonLink>
              {!needsSchedule && isSelectedSeasonActive ? (
                <ButtonLink
                  variant="tertiary"
                  size="md"
                  showArrow
                  to={leaguePath('/setup')}
                >
                  {t('setup.title')}
                </ButtonLink>
              ) : null}
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  )
}
