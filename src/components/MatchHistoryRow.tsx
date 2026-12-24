import { useTranslation } from 'react-i18next'
import { formatMatchDate } from '../lib/formatDate'
import type { getRankedMatchResult } from '../lib/rankedMatchHistory'
import { roundRating } from '../lib/ratings'

interface MatchHistoryRowProps {
  accordionName: string
  outcome: 'W' | 'L' | 'forfeit' | 'cancelled' | 'playing' | 'upNext' | 'scheduled' | null
  matchDate: string | null
  context: string
  score: { player: number; opponents: number } | null
  playerName: string
  partnerNames: string[]
  opponentNames: string[]
  isPersonal?: boolean
  rating: { kind: 'ranked'; result: ReturnType<typeof getRankedMatchResult> }
    | { kind: 'rating'; total: number | null; change: number | null }
}

const outcomes = {
  playing: {
    label: 'me.matchGroups.playing',
    tint: 'border-l-emerald-400/85 from-emerald-400/10 text-emerald-300',
  },
  upNext: {
    label: 'me.matchGroups.upNext',
    tint: 'border-l-amber-400/85 from-amber-400/10 text-amber-200',
  },
  scheduled: {
    label: 'home.scheduled',
    tint: 'border-l-sky-400/85 from-sky-400/10 text-sky-200',
  },
  W: {
    label: 'me.rankedHistory.victory',
    tint: 'border-l-emerald-400/85 from-emerald-400/10 text-emerald-300',
  },
  L: {
    label: 'me.rankedHistory.defeat',
    tint: 'border-l-rose-400/85 from-rose-400/10 text-rose-300',
  },
  forfeit: {
    label: 'personal.forfeit',
    tint: 'border-l-amber-400/85 from-amber-400/10 text-amber-200',
  },
  cancelled: {
    label: 'status.cancelled',
    tint: 'border-l-slate-500 from-slate-800/50 text-slate-300',
  },
  unknown: {
    label: 'profile.matchResultUnavailable',
    tint: 'border-l-slate-500 from-slate-800/50 text-slate-300',
  },
} as const

export function MatchHistoryRow({
  accordionName,
  outcome,
  matchDate,
  context,
  score,
  playerName,
  partnerNames,
  opponentNames,
  isPersonal = false,
  rating,
}: MatchHistoryRowProps) {
  const { t, i18n } = useTranslation()
  const { label, tint } = outcomes[outcome ?? 'unknown']
  const dateLabel = formatMatchDate(matchDate, i18n.language)
  const opponents = opponentNames.join(' & ')
  const pending = outcome === 'playing' || outcome === 'upNext' || outcome === 'scheduled'
  const unrated = outcome === 'forfeit' || outcome === 'cancelled'
  const result = rating.kind === 'ranked' && !unrated ? rating.result : null
  const total = rating.kind === 'rating' && !unrated && rating.total !== null ? roundRating(rating.total) : null
  const change = rating.kind === 'rating' && !unrated && rating.change !== null ? roundRating(rating.change) : result?.change ?? null
  const delta = change === null ? null : change > 0 ? `+${change}` : change < 0 ? `−${Math.abs(change)}` : '0'
  const changeColor = change === null || change === 0 ? 'text-[#B6C2D4]' : change > 0 ? 'text-[#34D399]' : 'text-[#FCA5A5]'
  const unavailable = rating.kind === 'ranked' ? 'me.rankedHistory.rpUnavailable' : 'me.shortRatingUnavailable'
  const unratedLabel = rating.kind === 'ranked' ? 'me.rankedHistory.unrated' : 'me.unrated'
  const detailLabel = rating.kind === 'rating' ? 'profile.ratingAfterMatch'
    : result?.progress && !result.promoted ? 'me.rankedHistory.progressAfter' : 'me.rankedHistory.rankAfter'
  const detailValue = rating.kind === 'rating' ? total
    : result?.promoted ? t('me.rankedHistory.promoted', { rank: result.rankAfter })
    : result?.progress ? t('me.rankedHistory.progressValue', { earned: result.progress.earned, span: result.progress.span })
    : result?.rankAfter ?? null

  return (
    <li className="min-w-0">
      <details name={accordionName} className="group rounded-xl border border-[#2B3D58] bg-[#111C2E]">
        <summary className={`ds-interactive grid min-h-14 cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto_minmax(3.5rem,auto)_0.75rem] items-center gap-x-2 gap-y-1.5 rounded-xl border-l-[3px] bg-linear-to-r to-transparent to-45% px-3 py-2.5 hover:bg-[#19283D]/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#34D399] sm:grid-cols-[minmax(6.25rem,1fr)_minmax(4rem,0.65fr)_minmax(0,1.45fr)_minmax(4.5rem,auto)_0.75rem] sm:gap-x-4 sm:px-4 [&::-webkit-details-marker]:hidden ${tint}`}>
          <span className={pending ? 'col-span-3 min-w-0 sm:col-span-2' : 'min-w-0'}>
            <span className="block text-sm leading-tight font-bold tracking-wide">{t(label)}</span>
            {(dateLabel || context) && <span className="mt-0.5 block text-[11px] wrap-anywhere text-[#B6C2D4]">
              {dateLabel && <time dateTime={matchDate ?? undefined}>{dateLabel}</time>}
              {dateLabel && context && ' · '}{context}
            </span>}
          </span>
          {!pending && <span className="text-lg leading-tight font-bold whitespace-nowrap text-[#F8FAFC] tabular-nums sm:text-xl">
            {score ? <>
              <span className="sr-only">{isPersonal
                ? t('me.rankedHistory.scoreLabel', { yours: score.player, theirs: score.opponents })
                : t('profile.matchScoreLabel', { name: playerName, player: score.player, opponents: score.opponents })}
              </span>
              <span aria-hidden="true">{score.player} <span className="text-[#64748B]">–</span> {score.opponents}</span>
            </> : <span className="text-[#B6C2D4]">—</span>}
          </span>}
          {opponents && <span className={`col-span-4 row-start-2 min-w-0 text-xs wrap-anywhere text-[#B6C2D4] sm:row-start-auto sm:text-sm ${pending ? 'sm:col-span-2' : 'sm:col-span-1'}`}>
            {t('me.rankedHistory.versus', { names: opponents })}
          </span>}
          {!pending && <span className={`col-start-3 row-start-1 text-right font-bold tabular-nums sm:col-start-4 ${changeColor}`}>
            {delta !== null ? (
              <>
                {rating.kind === 'rating' && <span className="block text-[11px] font-medium text-[#B6C2D4]">{t('profile.rating')}</span>}
                <span className="text-lg leading-tight whitespace-nowrap sm:text-xl">
                  {rating.kind === 'ranked' ? t('me.rankedHistory.change', { delta }) : delta}
                </span>
              </>
            ) : unrated ? <span className="text-xs">{t(unratedLabel)}</span>
              : <><span aria-hidden="true">—</span><span className="sr-only">{t(unavailable)}</span></>}
          </span>}
          <span aria-hidden="true" className="col-start-4 row-start-1 h-1.5 w-1.5 rotate-45 justify-self-center border-r border-b border-[#B6C2D4] group-open:rotate-[225deg] sm:col-start-5" />
        </summary>
        <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2 rounded-b-xl border-t border-[#2B3D58] bg-[#0B1422] px-3.5 py-3 sm:px-4">
          <dl className="flex max-w-full flex-wrap gap-x-5 gap-y-2">
            <div className="min-w-0">
              <dt className="text-xs text-[#B6C2D4]">{t(isPersonal ? 'personal.yourPair' : 'me.pair')}</dt>
              <dd className="text-sm font-semibold wrap-anywhere text-[#F8FAFC]">{[isPersonal ? t('personal.you') : playerName, ...partnerNames].join(' & ')}</dd>
            </div>
            {opponents && <div className="min-w-0">
              <dt className="text-xs text-[#B6C2D4]">{t('me.rankedHistory.opponents')}</dt>
              <dd className="text-sm font-semibold wrap-anywhere text-[#F8FAFC]">{opponents}</dd>
            </div>}
          </dl>
          {pending ? null : detailValue !== null ? <dl>
            <dt className="text-xs text-[#B6C2D4]">{t(detailLabel)}</dt>
            <dd className="text-sm font-semibold text-[#34D399] tabular-nums">{detailValue}</dd>
          </dl> : delta === null && <p className="self-center text-xs font-semibold text-[#B6C2D4]">
            {t(unrated ? rating.kind === 'ranked' ? 'me.rankedHistory.noRpChange' : unratedLabel : unavailable)}
          </p>}
        </div>
      </details>
    </li>
  )
}
