import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PersonalTournamentCard } from '../components/PersonalTournamentCard'
import { HomeCompetition } from '../components/HomeCompetition'
import { ArchivedSeasonBanner } from '../components/ArchivedSeasonBanner'
import { ErrorState, SetupBanner } from '../components/Layout'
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

  return <div>
    <h1 tabIndex={-1} className="sr-only">{selectedSeason?.name ?? t('dashboard.title')}</h1>
    <SetupBanner />
    <ArchivedSeasonBanner />
    {isError ? <ErrorState message={error?.message ?? t('error.title')} /> : <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <PersonalTournamentCard />
      <HomeCompetition />
    </div>}
    {canManage ? <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-emerald-300">
      <Link to={leaguePath(needsSchedule ? schedulePath : isSelectedSeasonActive ? '/live' : '/setup')} className="inline-flex min-h-11 items-center hover:underline">
        {t(needsSchedule ? 'live.createSchedule' : isSelectedSeasonActive ? 'dashboard.liveMode' : 'setup.title')} ›
      </Link>
    </div> : null}
  </div>
}
