import { useStandings } from '../hooks/useStandings'
import { getLeagueDuelProgress } from '../lib/leagueTeamDuel'
import { useTranslation } from 'react-i18next'
import { PersonalTournamentCard } from '../components/PersonalTournamentCard'
import { HomeCompetition } from '../components/HomeCompetition'
import { ArchivedSeasonBanner } from '../components/ArchivedSeasonBanner'
import { ErrorState, SetupBanner } from '../components/Layout'
import { ButtonLink, Card, SectionHeader, StatusBadge } from '../components/ui'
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
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <PersonalTournamentCard overview={id => id ? <MyStanding id={id} /> : <HomeCompetition compact />} />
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

function MyStanding({ id }: { id: string }) {
  const { t } = useTranslation()
  const { leaguePath } = useLeague()
  const { selectedSeason } = useSeason()
  const { standings, mixerStandings } = useStandings()
  const { data: matches = [] } = useMatches()
  const team = standings.find(row => row.players.some(p => p.poolPlayerId === id))
  const individual = mixerStandings.find(row => row.playerId === id)
  const duel = selectedSeason?.format === 'team_duel' ? getLeagueDuelProgress(matches) : null
  const rank = individual?.rank ?? team?.rank
  const wins = individual?.wins ?? team?.wins ?? 0
  const losses = individual ? individual.played - individual.wins : (team?.losses ?? 0)
  const points = team?.points

  return (
    <Card as="section" tone="default" className="space-y-4">
      <SectionHeader
        title={t('ux.standing')}
        subtitle={individual?.name ?? team?.team.name}
        className="mb-0"
      />
      <dl className="grid grid-cols-2 gap-3 rounded-xl border border-[#2B3D58] bg-[#0B1422] p-3.5 text-center">
        <div>
          <dt className="text-xs font-semibold tracking-wide text-[#B6C2D4] uppercase">
            {duel && team ? t('leagueDuel.gameWins') : t('rankings.rank')}
          </dt>
          <dd className="ds-score mt-1 text-[#34D399]">
            {duel && team ? duel.wins.get(team.team.id) ?? 0 : rank ? `#${rank}` : '—'}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold tracking-wide text-[#B6C2D4] uppercase">
            {points != null && !duel ? t('standings.points') : t('home.record')}
          </dt>
          <dd className="ds-score mt-1 text-[#F8FAFC]">
            {points != null && !duel ? points : `${wins}–${losses}`}
          </dd>
        </div>
      </dl>
      {duel ? (
        <p className="text-sm text-[#B6C2D4]">
          {t('leagueDuel.progress', { completed: matches.length - duel.remaining, total: matches.length })}
        </p>
      ) : null}
      <ButtonLink to={leaguePath('/standings')} variant="secondary" size="md" fullWidth showArrow>
        {t('home.openStandings')}
      </ButtonLink>
    </Card>
  )
}
