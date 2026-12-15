import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { DashboardHighlights } from '../components/DashboardHighlights'
import { PersonalTournamentCard } from '../components/PersonalTournamentCard'
import { MatchCard } from '../components/MatchCard'
import { LeagueTeamDuelScoreboard } from '../components/LeagueTeamDuelScoreboard'
import { ArchivedSeasonBanner } from '../components/ArchivedSeasonBanner'
import { ErrorState, PageHeader, SetupBanner } from '../components/Layout'
import { StandingsTable } from '../components/StandingsTable'
import { MixerStandings } from '../components/MixerStandings'
import { useSeason } from '../context/SeasonContext'
import { useMatches } from '../hooks/useMatches'
import { useStandings } from '../hooks/useStandings'
import { useTeamsWithPlayers } from '../hooks/useTeams'
import { usePlayerPool } from '../hooks/usePlayerPool'
import { computeLeagueHighlights } from '../lib/engagement'
import { useLeague } from '../context/LeagueContext'
import { useAuth } from '../context/AuthContext'

export function Dashboard() {
  const { t } = useTranslation()
  const { league, leaguePath } = useLeague()
  const { isAdmin } = useAuth()
  const { selectedSeason, isSelectedSeasonActive } = useSeason()
  const { standings, mixerStandings, isError, error } = useStandings()
  const mixer = selectedSeason?.format === 'mixer'
  const { data: matches } = useMatches()
  const { data: teams } = useTeamsWithPlayers()
  const { data: playerPool } = usePlayerPool()

  const highlights = useMemo(
    () => computeLeagueHighlights(matches ?? []),
    [matches],
  )

  if (isError) return <ErrorState message={(error as Error).message} />

  const allMatches = matches ?? []
  const teamCount = teams?.length ?? 0
  const assignedPlayerCount = (teams ?? []).reduce(
    (sum, team) => sum + team.players.length,
    0,
  )
  const poolPlayerCount = playerPool?.filter((player) => player.status === 'active').length ?? 0
  const setupIncomplete = isSelectedSeasonActive && (teamCount < 2 || allMatches.length === 0)
  const upcoming = allMatches.filter((m) => m.status === 'scheduled').slice(0, 3)

  const recent = allMatches
    .filter((m) => m.status === 'completed' || m.status === 'forfeit')
    .slice(0, 3)

  const seasonComplete =
    allMatches.length > 0 &&
    allMatches.every((m) => m.status !== 'scheduled')
  const showRecap =
    Boolean(selectedSeason) && (!isSelectedSeasonActive || seasonComplete)

  return (
    <div>
      <SetupBanner />
      <ArchivedSeasonBanner />
      <PageHeader
        title={selectedSeason?.name ?? t('dashboard.title')}
        subtitle={t(mixer ? 'mixerResults.dashboard' : selectedSeason?.format === 'team_duel' ? 'leagueDuel.dashboardSubtitle' : 'dashboard.subtitleDynamic', {
          teams: teamCount,
          players: assignedPlayerCount,
        })}
        action={
          isSelectedSeasonActive
            ? { label: t('dashboard.liveMode'), to: leaguePath('/live') }
            : undefined
        }
      />

      <PersonalTournamentCard />
      <LeagueTeamDuelScoreboard />

      {setupIncomplete && isAdmin && league.status === 'active' ? mixer ? (
        <Link to={leaguePath('/setup')} className="mb-6 inline-flex min-h-11 items-center rounded-xl bg-emerald-600 px-4 font-bold text-white">
          {t('live.createSchedule')}
        </Link>
      ) : (
        <section className="mb-8 overflow-hidden rounded-2xl border border-emerald-400/35 bg-[#0b111e] shadow-xl">
          <div className="border-b border-emerald-400/20 bg-gradient-to-r from-[#0a1d1a] via-[#0d2420] to-[#0b1526] px-5 py-5 text-white sm:px-6">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
              {t('dashboard.getStartedEyebrow')}
            </p>
            <h2 className="mt-1 text-xl font-bold text-white">{t('dashboard.getStartedTitle')}</h2>
            <p className="mt-1 text-sm text-slate-300">{t('dashboard.getStartedDescription')}</p>
          </div>
          <ol className="grid gap-0 sm:grid-cols-3">
            <SetupStep
              number={1}
              done={poolPlayerCount >= 2}
              title={t('dashboard.stepPlayers')}
              detail={t('dashboard.stepPlayersDetail')}
              to={leaguePath('/setup?section=players')}
            />
            <SetupStep
              number={2}
              done={teamCount >= 2}
              title={t('dashboard.stepTeams')}
              detail={t('dashboard.stepTeamsDetail')}
              to={leaguePath('/setup?section=teams')}
            />
            <SetupStep
              number={3}
              done={allMatches.length > 0}
              title={t('dashboard.stepSchedule')}
              detail={t('dashboard.stepScheduleDetail')}
              to={leaguePath('/matches')}
            />
          </ol>
        </section>
      ) : null}

      {showRecap && selectedSeason ? (
        <div className="mb-6 rounded-xl border border-emerald-400/35 bg-emerald-950/35 px-4 py-3 text-sm text-emerald-100">
          <p className="font-semibold text-white">{t('recap.dashboardTitle')}</p>
          <p className="mt-1 text-slate-300">{t('recap.dashboardMessage')}</p>
          <Link
            to={leaguePath(`/seasons/${selectedSeason.id}/recap`)}
            className="mt-2 inline-flex font-semibold text-emerald-300 underline-offset-2 hover:text-emerald-200 hover:underline"
          >
            {t('recap.dashboardLink')}
          </Link>
        </div>
      ) : null}

      <DashboardHighlights highlights={highlights} />

      {selectedSeason?.format !== 'team_duel' ? (
        <section className="mb-8">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">
              {t('dashboard.standings')}
            </h2>
            <Link to={leaguePath('/standings')} className="text-sm font-medium text-emerald-300 hover:text-emerald-200 hover:underline">
              {t('common.viewAll')}
            </Link>
          </div>
          {mixer ? <MixerStandings rows={mixerStandings.slice(0, 5)} /> : <StandingsTable rows={standings} compact />}
        </section>
      ) : null}

      <div className="grid gap-8 md:grid-cols-2">
        <section>
          <h2 className="mb-3 text-lg font-semibold text-white">
            {t('dashboard.upcomingMatches')}
          </h2>
          {upcoming.length === 0 ? (
            <p className="text-sm text-slate-400">{t('dashboard.noUpcoming')}</p>
          ) : (
            <div className="space-y-4">
              {upcoming.map((match) => (
                <MatchCard key={match.id} match={match} showForm={false} />
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-lg font-semibold text-white">
            {t('dashboard.recentResults')}
          </h2>
          {recent.length === 0 ? (
            <p className="text-sm text-slate-400">{t('dashboard.noResults')}</p>
          ) : (
            <div className="space-y-4">
              {recent.map((match) => (
                <MatchCard key={match.id} match={match} showForm={false} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function SetupStep({
  number,
  done,
  title,
  detail,
  to,
}: {
  number: number
  done: boolean
  title: string
  detail: string
  to: string
}) {
  const { t } = useTranslation()

  return (
    <li className="border-b border-slate-800 p-4 last:border-0 sm:border-b-0 sm:border-r sm:last:border-r-0">
      <div className="flex items-start gap-3">
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
            done
              ? 'bg-emerald-600 text-white'
              : 'border border-emerald-400/35 bg-emerald-950/50 text-emerald-300'
          }`}
          aria-hidden="true"
        >
          {done ? '✓' : number}
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-white">{title}</p>
          <p className="mt-0.5 text-sm text-slate-400">{detail}</p>
          {done ? (
            <span className="mt-2 inline-flex text-xs font-bold text-emerald-300">
              {t('dashboard.stepDone')}
            </span>
          ) : (
            <Link
              to={to}
              className="mt-2 inline-flex min-h-10 items-center rounded-lg font-bold text-emerald-300 underline-offset-4 hover:text-emerald-200 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              {t('dashboard.stepAction')} →
            </Link>
          )}
        </div>
      </div>
    </li>
  )
}
