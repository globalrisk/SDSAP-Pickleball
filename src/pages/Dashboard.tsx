import { useStandings } from '../hooks/useStandings'
import { getLeagueDuelProgress } from '../lib/leagueTeamDuel'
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
      <PersonalTournamentCard overview={id => id ? <MyStanding id={id} /> : <HomeCompetition compact />} />
    </div>}
    {canManage ? <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-emerald-300">
      <Link to={leaguePath(needsSchedule ? schedulePath : isSelectedSeasonActive ? '/live' : '/setup')} className="inline-flex min-h-11 items-center hover:underline">
        {t(needsSchedule ? 'live.createSchedule' : isSelectedSeasonActive ? 'dashboard.liveMode' : 'setup.title')} ›
      </Link>
    </div> : null}
  </div>
}

function MyStanding({id}: {id:string}) {
  const {t} = useTranslation()
  const {leaguePath} = useLeague()
  const {selectedSeason} = useSeason()
  const {standings,mixerStandings} = useStandings()
  const {data:matches=[]} = useMatches()
  const team = standings.find(row => row.players.some(p => p.poolPlayerId === id))
  const individual = mixerStandings.find(row => row.playerId === id)
  const duel = selectedSeason?.format === 'team_duel' ? getLeagueDuelProgress(matches) : null
  const rank = individual?.rank ?? team?.rank
  return <Link to={leaguePath('/standings')} className="block rounded-2xl border border-emerald-800 bg-emerald-950/35 p-4">
    <div className="flex items-center justify-between gap-3 font-bold"><span>{t('ux.standing')} · {individual?.name ?? team?.team.name}</span>
      <strong className="text-2xl">{duel && team ? duel.wins.get(team.team.id) ?? 0 : rank ? '#'+rank : '—'}</strong></div>
    {duel && <p>{t('leagueDuel.gameWins')} · {t('leagueDuel.progress',{completed: matches.length-duel.remaining,total:matches.length})}</p>}
    <p className="mt-2 text-sm text-emerald-300">{t('home.openStandings')} ›</p>
  </Link>
}
