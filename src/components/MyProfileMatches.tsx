import { useId } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { buildPersonalTournament } from '../lib/personalTournament'
import { resolveMatchLineups } from '../lib/playerMatches'
import { ratingChanges } from '../lib/myProfile'
import { formatMatchDate } from '../lib/formatDate'
import { getRankedMatchResult, getRankedPlacementMatches } from '../lib/rankedMatchHistory'
import { roundRating } from '../lib/ratings'
import { MatchHistoryRow } from './MatchHistoryRow'
import { ProfileMatchup } from './ProfileMatchup'
import { RankedMatchHistoryProgress } from './RankedMatchHistory'
import type { MatchWithTeams, PlayerProfile, Season } from '../types'

export function MyProfileMatches({ profile, matches, season, names, showRatings, preview = false }: {
  profile: PlayerProfile; matches: MatchWithTeams[]; season: Season | null; names: Map<string, string>; showRatings: boolean; preview?: boolean
}) {
  const { t, i18n } = useTranslation()
  const { leaguePath } = useLeague()
  const accordionName = useId()
  if (!season) return <p className="rounded-xl border border-slate-700/80 bg-[#0b111e] p-5 text-sm text-slate-400">{t('me.noSeason')}</p>
  const summary = buildPersonalTournament(profile.id, season.id, matches, profile.history)
  const changes = showRatings ? ratingChanges(profile.history) : undefined
  const rankedHistory = !showRatings
  const fullHistory = rankedHistory && !preview
  const placements = rankedHistory && profile.ranked ? getRankedPlacementMatches(profile.history) : undefined
  const remaining = summary.remainingMatches.filter(match => match.id !== summary.playingMatch?.id && match.id !== summary.upNextMatch?.id)
  const groups = [
    { key: 'playing', matches: summary.playingMatch ? [summary.playingMatch] : [] },
    { key: 'upNext', matches: summary.upNextMatch ? [summary.upNextMatch] : [] },
    { key: 'remaining', matches: remaining },
    { key: 'results', matches: summary.results },
  ]
  return <section className="space-y-4">
    {fullHistory ? <header>
      <h2 className="text-2xl leading-tight font-bold tracking-tight text-white sm:text-3xl">{t('me.rankedHistory.title')}</h2>
      <p className="mt-1 text-sm text-slate-400">{season.name}</p>
    </header> : <div><h2 className="text-lg font-bold text-white">{season.name}</h2><p className="mt-1 text-sm text-slate-400">{t(showRatings ? 'me.seasonMatches' : 'me.tournamentMatches')}</p></div>}
    {fullHistory && summary.results.length > 0 && <RankedMatchHistoryProgress ranked={profile.ranked} />}
    {!summary.hasFixtures ? <p className="rounded-xl border border-slate-700/80 bg-[#0b111e] p-5 text-sm text-slate-400">{t(showRatings ? 'me.noFixtures' : 'me.noTournamentFixtures')}</p> : groups.map(group => group.matches.length ? <section key={group.key} className="space-y-3">
      <div className="flex items-center gap-2"><h3 className="font-bold text-white">{t(rankedHistory && group.key === 'results' ? 'me.rankedHistory.completed' : `me.matchGroups.${group.key}`)}</h3><span className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-xs font-bold tabular-nums text-emerald-300">{group.matches.length}</span></div>
      {group.key === 'remaining' && !preview ? <p className="text-xs text-slate-400">{t('personal.flexibleOrder')}</p> : null}
      <ul className={rankedHistory && group.key === 'results' ? 'grid gap-2' : 'grid gap-3 lg:grid-cols-2'}>{(preview ? group.matches.slice(0, 2) : group.matches).map(match => {
        const { homeIds, awayIds } = resolveMatchLineups(match)
        const home = homeIds.includes(profile.id)
        const partnerIds = (home ? homeIds : awayIds).filter(id => id !== profile.id)
        const opponentIds = home ? awayIds : homeIds
        const lookup = (id: string) => names.get(id) ?? [...(match.home_team.players ?? []), ...(match.away_team.players ?? [])].find(player => player.pool_player_id === id)?.name ?? '?'
        const result = match.status === 'scheduled' || match.status === 'cancelled' ? null : summary.won(match) ? 'W' : 'L'
        const score = match.status !== 'forfeit' && match.home_score != null && match.away_score != null
          ? { yours: home ? match.home_score : match.away_score, opponents: home ? match.away_score : match.home_score } : null
        const roundLabel = match.duel_sequence_number != null ? t('leagueDuel.gameLabel', { game: match.duel_sequence_number, round: match.round_number }) : t('personal.round', { number: match.round_number })
        if (rankedHistory && group.key === 'results') {
          const outcome = match.status === 'forfeit' || match.status === 'cancelled' ? match.status : match.winner_team_id ? result : null
          const rankedResult = match.status === 'completed' && match.winner_team_id
            ? getRankedMatchResult(profile.ranked, match.id, i18n.language, placements?.has(match.id)) : null
          return <MatchHistoryRow
            key={match.id}
            accordionName={accordionName}
            outcome={outcome}
            matchDate={match.result_recorded_at}
            context={roundLabel}
            playerName={profile.name}
            partnerNames={partnerIds.map(lookup)}
            opponentNames={opponentIds.map(lookup)}
            score={match.status !== 'cancelled' && score ? { player: score.yours, opponents: score.opponents } : null}
            isPersonal
            rating={{ kind: 'ranked', result: rankedResult }}
          />
        }
        const change = changes?.get(match.id)
        const roundedChange = change == null ? null : roundRating(change)
        const live = group.key === 'playing' || group.key === 'upNext'
        const badge = match.status === 'cancelled' ? t('status.cancelled') : match.status === 'forfeit' ? `${t(result === 'W' ? 'personal.win' : 'personal.loss')} · ${t('personal.forfeit')}` : result ? t(result === 'W' ? 'personal.win' : 'personal.loss') : live ? t(`me.matchGroups.${group.key}`) : t('status.scheduled')
        const badgeClass = match.status === 'forfeit' ? 'border border-amber-400/35 bg-amber-950/50 text-amber-200' : result === 'L' ? 'border border-rose-500/35 bg-rose-950/50 text-rose-200' : result === 'W' || live ? 'border border-emerald-400/35 bg-emerald-950/50 text-emerald-200' : 'border border-slate-700 bg-slate-800/80 text-slate-300'
        return <li key={match.id} className={`flex min-w-0 flex-col overflow-hidden rounded-xl border bg-[#0b111e] shadow-md ${live ? 'border-emerald-400/50' : 'border-slate-700/80'}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-3 pt-3 sm:px-4 sm:pt-4">
            <p className="text-xs font-medium text-slate-400">{roundLabel}</p>
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${badgeClass}`}>{badge}</span>
          </div>
          <div className="flex-1 px-3 pb-3 sm:px-4 sm:pb-4"><ProfileMatchup
            pair={[{ id: profile.id, name: profile.name, isYou: true }, ...partnerIds.map(id => ({ id, name: lookup(id) }))]}
            opponents={opponentIds.map(id => ({ id, name: lookup(id) }))}
            pairLabel={t('personal.yourPair')} score={score}
          /></div>
          {result || live ? <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 px-3 py-2.5 text-xs sm:px-4">
            <span className="text-slate-400">{result ? formatMatchDate(match.result_recorded_at, i18n.language) : group.key === 'playing' ? match.live_court_number ? t('me.court', { number: match.live_court_number }) : t('me.matchGroups.playing') : t('me.matchGroups.upNext')}</span>
            {match.status === 'forfeit' ? <span className="text-amber-300">{t('me.unrated')}</span> : showRatings && match.status === 'completed' ? (
              <span title={roundedChange == null ? t('me.ratingUnavailable') : undefined} className={`font-semibold tabular-nums ${change != null && change > 0 ? 'text-emerald-300' : change != null && change < 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                {roundedChange == null ? t('me.shortRatingUnavailable') : t('me.matchRating', { delta: `${roundedChange > 0 ? '+' : ''}${roundedChange}` })}
              </span>
            ) : null}
          </div>
          : null}
        </li>
      })}</ul>
    </section> : null)}
    {preview ? <Link to={leaguePath('/me?tab=matches')} className="inline-flex min-h-11 items-center text-sm font-semibold text-emerald-300 underline underline-offset-4 hover:text-emerald-200">{t('me.allMyMatches')}</Link> : null}
  </section>
}
