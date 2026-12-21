import { useId } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { buildPersonalTournament } from '../lib/personalTournament'
import { resolveMatchLineups } from '../lib/playerMatches'
import { ratingChanges } from '../lib/myProfile'
import { getRankedMatchResult, getRankedPlacementMatches } from '../lib/rankedMatchHistory'
import { MatchHistoryRow } from './MatchHistoryRow'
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
  const totals = showRatings ? new Map(profile.history.filter(point => point.matchId && !point.legacy).map(point => [point.matchId, point.rating])) : undefined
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
      <ul className="grid gap-2">{(preview ? group.matches.slice(0, 2) : group.matches).map(match => {
        const { homeIds, awayIds } = resolveMatchLineups(match)
        const home = homeIds.includes(profile.id)
        const partnerIds = (home ? homeIds : awayIds).filter(id => id !== profile.id)
        const opponentIds = home ? awayIds : homeIds
        const lookup = (id: string) => names.get(id) ?? [...(match.home_team.players ?? []), ...(match.away_team.players ?? [])].find(player => player.pool_player_id === id)?.name ?? '?'
        const completed = match.status === 'completed'
        const outcome = match.status === 'scheduled'
          ? group.key === 'playing' || group.key === 'upNext' ? group.key : 'scheduled'
          : match.status !== 'completed' ? match.status
          : !match.winner_team_id ? null : summary.won(match) ? 'W' : 'L'
        const score = completed && match.home_score != null && match.away_score != null
          ? { player: home ? match.home_score : match.away_score, opponents: home ? match.away_score : match.home_score } : null
        const roundLabel = match.duel_sequence_number != null ? t('leagueDuel.gameLabel', { game: match.duel_sequence_number, round: match.round_number }) : t('personal.round', { number: match.round_number })
        const court = outcome === 'playing' && match.live_court_number ? t('me.court', { number: match.live_court_number }) : null
        const rankedResult = rankedHistory && completed && match.winner_team_id
          ? getRankedMatchResult(profile.ranked, match.id, i18n.language, placements?.has(match.id)) : null
        return <MatchHistoryRow
          key={match.id}
          accordionName={accordionName}
          outcome={outcome}
          matchDate={match.status === 'scheduled' ? null : match.result_recorded_at}
          context={[roundLabel, court].filter(Boolean).join(' · ')}
          playerName={profile.name}
          partnerNames={partnerIds.map(lookup)}
          opponentNames={opponentIds.map(lookup)}
          score={score}
          isPersonal
          rating={showRatings
            ? { kind: 'rating', total: totals?.get(match.id) ?? null, change: changes?.get(match.id) ?? null }
            : { kind: 'ranked', result: rankedResult }}
        />
      })}</ul>
    </section> : null)}
    {preview ? <Link to={leaguePath('/me?tab=matches')} className="inline-flex min-h-11 items-center text-sm font-semibold text-emerald-300 underline underline-offset-4 hover:text-emerald-200">{t('me.allMyMatches')}</Link> : null}
  </section>
}
