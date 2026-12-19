import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { usePlayerPreference } from '../hooks/usePlayerPreference'
import { usePlayerProfile } from '../hooks/usePlayerProfile'
import { buildPersonalTournament } from '../lib/personalTournament'
import { resolveMatchLineups } from '../lib/playerMatches'
import { usesRanked } from '../lib/ranked'
import { roundRating } from '../lib/ratings'
import type { MatchWithTeams, Season } from '../types'

export function PersonalTournamentDetails({ player, season, matches, names, preference }: {
  player: { id: string; name: string }
  season: Season
  matches: MatchWithTeams[]
  names: ReadonlyMap<string, string>
  preference: ReturnType<typeof usePlayerPreference>
}) {
  const { t } = useTranslation()
  const { league, leaguePath } = useLeague()
  const profile = usePlayerProfile(player.id)
  const showRatings = !usesRanked(league.id) && !profile.data?.ranked
  const summary = buildPersonalTournament(player.id, season.id, matches, showRatings ? profile.data?.history ?? [] : [])
  const delta = summary.ratingDelta == null ? null : roundRating(summary.ratingDelta)
  const signedDelta = delta != null && delta > 0 ? `+${delta}` : String(delta)
  const isComplete = summary.hasFixtures && summary.remaining === 0
  const recapText = [
    `${player.name} · ${season.name}`,
    t('personal.recapRecord', { wins: summary.wins, losses: summary.losses }),
    showRatings && delta != null ? t('personal.recapRating', { delta: signedDelta }) : null,
    showRatings && summary.endingRating != null ? t('personal.recapEnding', { rating: roundRating(summary.endingRating) }) : null,
    summary.forfeits ? t('personal.forfeits', { count: summary.forfeits }) : null,
  ].filter(Boolean).join('\n')
  const [copyResult, setCopyResult] = useState<{ text: string; status: 'copied' | 'failed' } | null>(null)
  const copyStatus = copyResult?.text === recapText ? copyResult.status : null

  async function copyRecap() {
    try {
      await navigator.clipboard.writeText(recapText)
      setCopyResult({ text: recapText, status: 'copied' })
    } catch {
      setCopyResult({ text: recapText, status: 'failed' })
    }
  }

  return <details className="mt-1">
    <summary className="min-h-11 cursor-pointer content-center rounded-lg text-sm font-semibold text-slate-300">{t(summary.results.length ? 'personal.results' : 'home.playerDetails', { count: summary.results.length })}</summary>
    <div className="space-y-2 rounded-xl border border-slate-700/80 bg-[#0b111e] px-3 pb-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
        <label className="inline-flex min-h-11 items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={preference.remember} onChange={event => preference.setRemember(event.target.checked)} className="size-4 accent-emerald-500" />{t('personal.remember')}</label>
        <Link to={leaguePath(`/players/${player.id}`)} className="inline-flex min-h-11 items-center font-semibold text-emerald-300">{t('personal.viewProfile')}</Link>
      </div>
      {summary.results.length > 0 ? <>
        <p className="text-sm text-slate-300">{t('personal.recapRecord', { wins: summary.wins, losses: summary.losses })}</p>
        {showRatings && (profile.isError ? <p className="text-xs text-amber-200">{t('personal.ratingError')} <button type="button" onClick={() => void profile.refetch()} className="min-h-11 font-semibold underline">{t('personal.retry')}</button></p>
          : <p className="text-xs text-slate-400">{delta == null ? t(profile.isLoading ? 'common.loading' : 'personal.ratingPending') : t('personal.recapRating', { delta: signedDelta })}</p>)}
        {summary.forfeits > 0 ? <p className="text-xs text-slate-400">{t('personal.forfeits', { count: summary.forfeits })}</p> : null}
        <ul className="divide-y divide-slate-800 border-t border-slate-800">
          {summary.results.map(match => {
            const { homeIds, awayIds } = resolveMatchLineups(match)
            const onHome = homeIds.includes(player.id)
            const opponents = (onHome ? awayIds : homeIds).map(id => names.get(id) ?? t('personal.unknownPlayer')).join(' & ')
            const partners = (onHome ? homeIds : awayIds).filter(id => id !== player.id).map(id => names.get(id) ?? t('personal.unknownPlayer')).join(', ')
            const result = match.status === 'cancelled' ? 'status.cancelled' : match.status === 'forfeit' ? 'personal.forfeit' : summary.won(match) ? 'personal.win' : 'personal.loss'
            const score = match.status === 'completed' && match.home_score != null && match.away_score != null
              ? ` ${onHome ? match.home_score : match.away_score}–${onHome ? match.away_score : match.home_score}` : ''
            return <li key={match.id} className="flex justify-between gap-3 py-2 text-sm">
              <div className="min-w-0 wrap-anywhere">
                <p className="font-semibold text-white">{t('personal.against', { names: opponents })}</p>
                <p className="text-xs text-slate-400">{t('personal.round', { number: match.round_number })}{partners ? ` · ${t('personal.partner', { name: partners })}` : ''}</p>
              </div>
              <span className="shrink-0 font-semibold text-emerald-300">{t(result)}{score}</span>
            </li>
          })}
        </ul>
      </> : null}
      {isComplete ? <div>
        <button type="button" disabled={showRatings && summary.played > 0 && delta == null} onClick={() => void copyRecap()} className="min-h-11 rounded-lg border border-slate-700 px-3 text-sm font-semibold text-emerald-300 disabled:opacity-50">{t('personal.copyRecap')}</button>
        {copyStatus ? <p role="status" className="mt-2 text-xs text-emerald-300">{t(`personal.${copyStatus}`)}</p> : null}
        {copyStatus === 'failed' ? <textarea readOnly value={recapText} aria-label={t('personal.copyRecap')} className="mt-2 h-32 w-full rounded-lg border border-slate-700 bg-[#070a12] p-3 text-sm" /> : null}
      </div> : null}
    </div>
  </details>
}
