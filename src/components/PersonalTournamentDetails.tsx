import { RecordBar } from './TournamentRecap'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { usePlayerProfile } from '../hooks/usePlayerProfile'
import { buildPersonalTournament } from '../lib/personalTournament'
import { usesRanked } from '../lib/ranked'
import { roundRating } from '../lib/ratings'
import type { MatchWithTeams, Season } from '../types'
import { Button, Card, TextArea } from './ui'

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

  return (
    <Card tone="default" className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="ds-card-title">{t('personal.results', { count: summary.results.length })}</h3>
        <p className="text-sm font-semibold text-[#F8FAFC]">{t('personal.recapRecord', { wins: summary.wins, losses: summary.losses })}</p>
      </div>
      <RecordBar stats={summary} />
      {showRatings && (
        profile.isError ? (
          <div className="flex flex-wrap items-center gap-2 text-xs text-amber-200">
            <span>{t('personal.ratingError')}</span>
            <Button variant="tertiary" size="md" onClick={() => void profile.refetch()} className="px-2 text-xs">
              {t('personal.retry')}
            </Button>
          </div>
        ) : (
          <p className="text-xs text-[#B6C2D4]">
            {delta == null ? t(profile.isLoading ? 'common.loading' : 'personal.ratingPending') : t('personal.recapRating', { delta: signedDelta })}
          </p>
        )
      )}
      {summary.forfeits > 0 ? <p className="text-xs text-[#B6C2D4]">{t('personal.forfeits', { count: summary.forfeits })}</p> : null}
      {isComplete ? (
        <div className="pt-2">
          <Button
            variant="secondary"
            size="md"
            disabled={showRatings && summary.played > 0 && delta == null}
            onClick={() => void copyRecap()}
          >
            {t('personal.copyRecap')}
          </Button>
          {copyStatus ? <p role="status" className="mt-2 text-xs font-semibold text-[#34D399]">{t(`personal.${copyStatus}`)}</p> : null}
          {copyStatus === 'failed' ? (
            <TextArea readOnly value={recapText} aria-label={t('personal.copyRecap')} className="mt-2 h-32" />
          ) : null}
        </div>
      ) : null}
    </Card>
  )
}
