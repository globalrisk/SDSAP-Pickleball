import { SquadLineups } from './SquadLineups'
import { useTranslation } from 'react-i18next'
import { useSeason } from '../context/SeasonContext'
import { useMatches } from '../hooks/useMatches'
import { useTeams } from '../hooks/useTeams'
import { getLeagueDuelProgress } from '../lib/leagueTeamDuel'
import { forecastLeagueDuelSeason } from '../lib/seasonForecast'
import { SeasonForecastSummary } from './SeasonForecastSummary'

export function LeagueTeamDuelScoreboard() {
  const { t } = useTranslation()
  const { selectedSeason } = useSeason()
  const { data: matches = [] } = useMatches()
  const { data: teams = [] } = useTeams()
  if (selectedSeason?.format !== 'team_duel' || matches.length === 0) return null
  const progress = getLeagueDuelProgress(matches)
  const champion = teams.find((team) => team.id === progress.clinchedTeamId)
  const playing = matches.filter((match) => match.status === 'scheduled' && match.live_status === 'playing')
  const forecast = teams.length === 2 ? forecastLeagueDuelSeason(matches, [teams[0]!.id, teams[1]!.id]) : null
  return (
    <section className="mb-6 rounded-2xl border border-[#34D399]/45 bg-[#111C2E] p-4 shadow-[0_12px_32px_-12px_rgba(2,6,23,0.75)] sm:p-5" aria-label={t('leagueDuel.scoreboard')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="ds-section-title">{t('leagueDuel.title')}</h2>
        <p className="text-sm font-semibold text-[#34D399]">{t('leagueDuel.progress', { completed: matches.length - progress.remaining, total: matches.length })}</p>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4">
        {teams.map((team) => (
          <div key={team.id} className="rounded-2xl border border-[#2B3D58] border-t-4 bg-[#0B1422] p-4 text-center" style={{ borderTopColor: team.color }}>
            <h3 className="flex items-center justify-center gap-1.5 text-sm font-bold text-[#F8FAFC] sm:text-base">
              <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/25" style={{ backgroundColor: team.color }} />
              <span>{team.name}</span>
            </h3>
            <p className="ds-score mt-2 text-[#F8FAFC]">{progress.wins.get(team.id) ?? 0}</p>
            <p className="mt-1 text-xs font-medium text-[#B6C2D4]">{t('leagueDuel.gameWins')}</p>
          </div>
        ))}
      </div>
      {teams.length === 2 && <SquadLineups key={selectedSeason.id} ids={teams.map(team => team.id)} />}
      <p className="mt-4 text-sm font-bold text-[#34D399]" role="status">
        {progress.complete ? progress.tied ? t('leagueDuel.jointChampions') : t('leagueDuel.champion', { name: champion?.name }) : champion ? t('leagueDuel.clinched', { name: champion.name, count: progress.remaining }) : t('leagueDuel.inProgress', { count: progress.remaining })}
      </p>
      <div className="mt-4 rounded-xl border border-[#2B3D58] bg-[#0B1422] p-3.5">
        {forecast ? <SeasonForecastSummary forecast={forecast} names={[teams[0]!.name, teams[1]!.name]} /> : <p className="text-sm text-[#B6C2D4]">{t('leagueDuel.forecastUnavailable')}</p>}
      </div>
      {playing.length ? (
        <ul className="mt-4 space-y-2 text-sm">
          {playing.map((match) => (
            <li key={match.id} className="rounded-xl border border-[#2B3D58] bg-[#19283D]/70 p-3.5 text-[#F8FAFC]">
              <p className="font-bold text-[#34D399]">{t('leagueDuel.onCourt', { court: match.live_court_number, game: match.duel_sequence_number })}</p>
              <p className="mt-1 text-[#B6C2D4]">{match.home_team.players?.map((p) => p.name).join(' + ')} {t('common.vs')} {match.away_team.players?.map((p) => p.name).join(' + ')}</p>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
