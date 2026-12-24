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
  const tone = outcome === 'won' ? 'text-[#34D399]' : outcome === 'lost' ? 'text-[#FCA5A5]' : 'text-[#B6C2D4]'
  const date = summary?.settledAt ?? bet.createdAt
  return <article className="min-w-0 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-4 shadow-[0_8px_24px_-12px_rgba(2,6,23,0.72)] sm:p-5">
    <header className={`flex flex-wrap items-center justify-between gap-2 ${tone}`}>
      <h2 className="text-base font-bold">{t(`betHistory.${outcome}`)}</h2>
      {net !== null ? <p className="text-lg font-bold tabular-nums" aria-label={t('betHistory.netChange', { amount: formatSignedPicklePoints(net) })}>{formatSignedPicklePoints(net)}</p> : null}
    </header>
    <p className="mt-2 text-sm font-semibold text-[#F8FAFC] [overflow-wrap:anywhere]">{t('betHistory.backed', { pair: backed.join(' + ') })}</p>
    <p className="mt-1 text-xs text-[#B6C2D4] [overflow-wrap:anywhere]">{t('common.vs')} {opposing.join(' + ')}</p>
    {otherBettor ? <p className="mt-2 text-sm text-[#B6C2D4] [overflow-wrap:anywhere]">{t('betHistory.betAgainst', { name: otherBettor })}</p> : null}
    <p className="mt-2 text-xs text-[#B6C2D4]">{summary?.seasonName ?? seasonName}{summary?.seasonName || seasonName ? ' · ' : ''}<time dateTime={date}>{new Date(date).toLocaleDateString(i18n.language)}</time></p>
  </article>
}
