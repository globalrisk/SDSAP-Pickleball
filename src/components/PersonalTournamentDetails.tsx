import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { usePlayerProfile } from '../hooks/usePlayerProfile'
import { buildPersonalTournament } from '../lib/personalTournament'
import { usesRanked } from '../lib/ranked'
import { roundRating } from '../lib/ratings'
import type { MatchWithTeams, Season } from '../types'

export function PersonalTournamentDetails({ player, season, matches }: {
  player: { id: string; name: string }
  season: Season
  matches: MatchWithTeams[]
}) {
  const { t } = useTranslation()
  const { league } = useLeague()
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

  return <div className="my-3 space-y-1">
    <h3 className="text-base font-bold text-white">{t('personal.results', { count: summary.results.length })}</h3>
    <p className="text-sm text-slate-300">{t('personal.recapRecord', { wins: summary.wins, losses: summary.losses })}</p>
    {showRatings && (profile.isError ? <p className="text-xs text-amber-200">{t('personal.ratingError')} <button type="button" onClick={() => void profile.refetch()} className="min-h-11 font-semibold underline">{t('personal.retry')}</button></p>
      : <p className="text-xs text-slate-400">{delta == null ? t(profile.isLoading ? 'common.loading' : 'personal.ratingPending') : t('personal.recapRating', { delta: signedDelta })}</p>)}
    {summary.forfeits > 0 ? <p className="text-xs text-slate-400">{t('personal.forfeits', { count: summary.forfeits })}</p> : null}
    {isComplete ? <div>
      <button type="button" disabled={showRatings && summary.played > 0 && delta == null} onClick={() => void copyRecap()} className="min-h-11 rounded-lg border border-slate-700 px-3 text-sm font-semibold text-emerald-300 disabled:opacity-50">{t('personal.copyRecap')}</button>
      {copyStatus ? <p role="status" className="mt-2 text-xs text-emerald-300">{t(`personal.${copyStatus}`)}</p> : null}
      {copyStatus === 'failed' ? <textarea readOnly value={recapText} aria-label={t('personal.copyRecap')} className="mt-2 h-32 w-full rounded-lg border border-slate-700 bg-[#070a12] p-3 text-sm" /> : null}
    </div> : null}
  </div>
}
