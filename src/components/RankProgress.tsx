import { useTranslation } from 'react-i18next'
import { getRankProgress } from '../lib/ranked'

interface RankProgressProps {
  score: number
  accent: string
  fill: string
  animate?: boolean
}

export function RankProgress({ score, accent, fill, animate }: RankProgressProps) {
  const { t, i18n } = useTranslation()
  const progress = getRankProgress(score, i18n.language)
  if (!progress) {
    return <p className="text-sm font-semibold text-slate-200">{t('rankings.progress.highestRank')}</p>
  }

  const { earned, span, remaining, nextRank } = progress
  const nextRankText = t('rankings.progress.toNextRank', { remaining, rank: nextRank })
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm font-semibold">
        <span>{nextRankText}</span>
        <span className="shrink-0 text-xs tabular-nums text-slate-300">{earned} / {span} RP</span>
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-white/20"
        role="progressbar"
        aria-label={t('rankings.progress.label')}
        aria-valuetext={nextRankText}
        aria-valuemin={0}
        aria-valuemax={span}
        aria-valuenow={earned}
      >
        <div
          className={`h-full origin-left rounded-full ${animate ? 'profile-rp-fill' : ''}`}
          style={{ width: `${(earned / span) * 100}%`, background: `linear-gradient(90deg, ${fill}, ${accent})` }}
        />
      </div>
    </div>
  )
}
