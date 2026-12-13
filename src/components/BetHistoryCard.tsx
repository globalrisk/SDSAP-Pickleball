import { useTranslation } from 'react-i18next'
import type { PickleBet } from '../lib/betsApi'
import { betHistoryResult, type BetHistorySummary } from '../lib/betHistory'
import { formatSignedPicklePoints } from '../lib/picklePoints'

export function BetHistoryCard({ bet, playerId, summary, seasonName }: {
  bet: PickleBet; playerId: string; summary?: BetHistorySummary; seasonName?: string
}) {
  const { t, i18n } = useTranslation()
  const { outcome, net } = betHistoryResult(bet, summary)
  const createdOffer = bet.creatorId === playerId
  const otherBettor = createdOffer ? bet.acceptorName : bet.creatorName
  const backedHome = createdOffer
    ? bet.creatorSide === bet.homeTeamId : bet.creatorSide !== bet.homeTeamId
  const backed = backedHome ? bet.homeNames : bet.awayNames
  const opposing = backedHome ? bet.awayNames : bet.homeNames
  const tone = outcome === 'won' ? 'text-emerald-300' : outcome === 'lost' ? 'text-rose-300' : 'text-slate-400'
  const date = summary?.settledAt ?? bet.createdAt
  return <article className="min-w-0 rounded-xl border border-slate-700/80 bg-[#0b111e] p-4 shadow-md">
    <header className={`flex flex-wrap items-center justify-between gap-2 ${tone}`}>
      <h2 className="text-base font-bold">{t(`betHistory.${outcome}`)}</h2>
      {net !== null ? <p className="text-lg font-bold tabular-nums" aria-label={t('betHistory.netChange', { amount: formatSignedPicklePoints(net) })}>{formatSignedPicklePoints(net)}</p> : null}
    </header>
    <p className="mt-2 text-sm font-semibold text-white [overflow-wrap:anywhere]">{t('betHistory.backed', { pair: backed.join(' + ') })}</p>
    <p className="mt-1 text-xs text-slate-400 [overflow-wrap:anywhere]">{t('common.vs')} {opposing.join(' + ')}</p>
    {otherBettor ? <p className="mt-2 text-sm text-slate-300 [overflow-wrap:anywhere]">{t('betHistory.betAgainst', { name: otherBettor })}</p> : null}
    <p className="mt-2 text-xs text-slate-500">{summary?.seasonName ?? seasonName}{summary?.seasonName || seasonName ? ' · ' : ''}<time dateTime={date}>{new Date(date).toLocaleDateString(i18n.language)}</time></p>
  </article>
}
