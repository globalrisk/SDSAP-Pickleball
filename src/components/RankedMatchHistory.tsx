import { useTranslation } from 'react-i18next'
import { formatMatchDate } from '../lib/formatDate'
import { division, hasRank, type Ranked } from '../lib/ranked'
import { getRankedMatchResult } from '../lib/rankedMatchHistory'
import type { MatchWithTeams } from '../types'
import { finishes, RankedBadge } from './RankCrest'
import { RankProgress } from './RankProgress'

export function RankedMatchHistoryProgress({ ranked }: { ranked?: Ranked }) {
  const { t, i18n } = useTranslation()
  if (!ranked || !hasRank(ranked)) return null

  const rank = division(ranked.rp, i18n.language)
  const [accent, , fill] = finishes[rank.index]!
  const ended = Boolean(ranked.periods?.at(-1)?.ended_at)

  return (
    <div className="grid min-w-0 gap-3 rounded-xl border border-sky-400/20 bg-linear-to-r from-sky-950/60 to-slate-900 px-3 py-3 sm:grid-cols-[minmax(9rem,auto)_minmax(0,1fr)] sm:items-center sm:gap-5 sm:px-4">
      <div className="flex min-w-0 items-center gap-2">
        <RankedBadge score={ranked.rp} className="size-11" />
        <div>
          <p className="text-xs font-semibold text-slate-300">{t(ended ? 'me.rankedHistory.finalRank' : 'me.rankedHistory.currentRank')}</p>
          <p className="text-lg leading-snug font-bold" style={{ color: accent }}>{rank.label}</p>
        </div>
      </div>
      {!ended && <RankProgress score={ranked.rp} accent={accent} fill={fill} />}
    </div>
  )
}

interface RankedHistoryMatchProps {
  match: MatchWithTeams
  ranked?: Ranked
  accordionName: string
  isPlacement: boolean
  won: boolean
  roundLabel: string
  partnerNames: string[]
  opponentNames: string[]
  score: { yours: number; opponents: number } | null
}

export function RankedHistoryMatch({
  match,
  ranked,
  accordionName,
  isPlacement,
  won,
  roundLabel,
  partnerNames,
  opponentNames,
  score,
}: RankedHistoryMatchProps) {
  const { t, i18n } = useTranslation()
  const forfeit = match.status === 'forfeit'
  const cancelled = match.status === 'cancelled'
  const label = cancelled ? t('status.cancelled') : forfeit ? t('personal.forfeit') : t(won ? 'me.rankedHistory.victory' : 'me.rankedHistory.defeat')
  const tint = cancelled ? 'border-l-slate-500 from-slate-800/50 text-slate-300' : forfeit ? 'border-l-amber-400/85 from-amber-400/10 text-amber-200'
    : won ? 'border-l-emerald-400/85 from-emerald-400/10 text-emerald-300' : 'border-l-rose-400/85 from-rose-400/10 text-rose-300'
  const result = match.status === 'completed' && match.winner_team_id
    ? getRankedMatchResult(ranked, match.id, i18n.language, isPlacement)
    : null
  const dateLabel = formatMatchDate(match.result_recorded_at, i18n.language)
  const opponents = opponentNames.join(' & ')
  const delta = result ? (result.change > 0 ? `+${result.change}` : result.change < 0 ? `−${Math.abs(result.change)}` : '0') : null
  const changeColor = !result || result.change === 0 ? 'text-slate-300' : result.change > 0 ? 'text-emerald-300' : 'text-rose-300'
  const progressLabel = result && !result.promoted && result.progress ? 'me.rankedHistory.progressAfter' : 'me.rankedHistory.rankAfter'
  const progressText = result?.promoted ? t('me.rankedHistory.promoted', { rank: result.rankAfter })
    : result?.progress ? t('me.rankedHistory.progressValue', { earned: result.progress.earned, span: result.progress.span })
    : result?.rankAfter

  return (
    <li className="min-w-0">
      <details name={accordionName} className="group rounded-lg border border-slate-700/80 bg-slate-900">
        <summary className={`grid min-h-14 cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto_minmax(3.5rem,auto)_0.75rem] items-center gap-x-2 gap-y-1.5 rounded-lg border-l-[3px] bg-linear-to-r to-transparent to-45% px-2.5 py-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:grid-cols-[minmax(6.25rem,1fr)_minmax(4rem,0.65fr)_minmax(0,1.45fr)_minmax(4.5rem,auto)_0.75rem] sm:gap-x-4 sm:px-4 [&::-webkit-details-marker]:hidden ${tint}`}>
          <span className="min-w-0">
            <span className="block text-sm leading-tight font-bold tracking-wide">{label}</span>
            <span className="mt-0.5 block text-[11px] text-slate-400">
              {dateLabel && <><time dateTime={match.result_recorded_at ?? undefined}>{dateLabel}</time> · </>}{roundLabel}
            </span>
          </span>
          <span className="text-lg leading-tight font-bold whitespace-nowrap text-slate-100 tabular-nums sm:text-xl">
            {score ? <>
              <span className="sr-only">{t('me.rankedHistory.scoreLabel', { yours: score.yours, theirs: score.opponents })}</span>
              <span aria-hidden="true">{score.yours} <span className="text-slate-400">–</span> {score.opponents}</span>
            </> : <span className="text-slate-400">—</span>}
          </span>
          {opponents && <span className="col-span-4 row-start-2 min-w-0 text-xs wrap-anywhere text-slate-300 sm:col-span-1 sm:row-start-auto sm:text-sm">
            {t('me.rankedHistory.versus', { names: opponents })}
          </span>}
          <span className={`col-start-3 row-start-1 text-right font-bold tabular-nums sm:col-start-4 ${changeColor}`}>
            {delta !== null ? (
              <span className="text-lg leading-tight whitespace-nowrap sm:text-xl">
                {t('me.rankedHistory.change', { delta })}
              </span>
            ) : forfeit || cancelled ? <span className="text-xs">{t('me.rankedHistory.unrated')}</span>
              : <><span aria-hidden="true">—</span><span className="sr-only">{t('me.rankedHistory.rpUnavailable')}</span></>}
          </span>
          <span aria-hidden="true" className="col-start-4 row-start-1 h-1.5 w-1.5 rotate-45 justify-self-center border-r border-b border-slate-400 group-open:rotate-[225deg] sm:col-start-5" />
        </summary>
        <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2 rounded-b-lg border-t border-slate-700/70 bg-slate-950/35 px-3 py-2.5 sm:px-4">
          <dl className="flex max-w-full flex-wrap gap-x-5 gap-y-2">
            <div>
              <dt className="text-xs text-slate-400">{t('personal.yourPair')}</dt>
              <dd className="text-sm font-semibold wrap-anywhere text-slate-200">{[t('personal.you'), ...partnerNames].join(' & ')}</dd>
            </div>
            {opponents && <div>
              <dt className="text-xs text-slate-400">{t('me.rankedHistory.opponents')}</dt>
              <dd className="text-sm font-semibold wrap-anywhere text-slate-200">{opponents}</dd>
            </div>}
          </dl>
          {progressText ? <dl>
            <dt className="text-xs text-slate-400">{t(progressLabel)}</dt>
            <dd className="text-sm font-semibold text-sky-200 tabular-nums">{progressText}</dd>
          </dl> : <p className="self-center text-xs font-semibold text-slate-400">
            {t(forfeit || cancelled ? 'me.rankedHistory.noRpChange' : 'me.rankedHistory.rpUnavailable')}
          </p>}
        </div>
      </details>
    </li>
  )
}
