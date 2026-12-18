import { useTranslation } from 'react-i18next'
import { division, hasRank, type Ranked } from '../lib/ranked'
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
