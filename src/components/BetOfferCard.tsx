import { useTranslation } from 'react-i18next'
import { addPoints, type PickleBet, type PickleWallet } from '../lib/betsApi'
import { hasBetFunds } from '../lib/matchBetting'
import { formatPicklePoints } from '../lib/picklePoints'
import { BetPairSummary, BetTerms } from './BetSlip'
import { Button, StatusBadge } from './ui'

export function BetOfferCard({ bet, playerId, wallet, canReview = false, pending = false, context, unavailableReason, onReview, onCancel }: {
  bet: PickleBet; playerId?: string; wallet?: PickleWallet; canReview?: boolean; pending?: boolean
  context?: string; unavailableReason?: string; onReview?: () => void; onCancel?: () => void
}) {
  const { t } = useTranslation()
  const ownOffer = bet.creatorId === playerId
  const personal = ownOffer || bet.acceptorId === playerId || (bet.state === 'open' && canReview)
  const creatorPair = bet.creatorSide === bet.homeTeamId ? bet.homeNames : bet.awayNames
  const opposingPair = bet.creatorSide === bet.homeTeamId ? bet.awayNames : bet.homeNames
  const stake = ownOffer ? bet.creatorStake : bet.acceptorStake
  const profit = ownOffer ? bet.acceptorStake : bet.creatorStake
  const otherName = ownOffer ? bet.acceptorName : bet.creatorName
  const funded = hasBetFunds(wallet?.available, stake)
  const shortfall = wallet && !funded
    ? addPoints(stake, wallet.available.startsWith('-') ? wallet.available.slice(1) : `-${wallet.available}`)
    : null
  const needsReview = bet.state === 'open' && !ownOffer && !!onReview
  const stateTone = bet.state === 'open' ? 'success' : bet.state === 'accepted' || bet.state === 'review' ? 'warning' : 'neutral'
  return <article className="bet-offer-card min-w-0 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-4 text-[#F8FAFC] shadow-[0_8px_24px_-12px_rgba(2,6,23,0.72)] sm:p-5">
    <header className="flex flex-wrap items-center justify-between gap-2 text-xs">
      <StatusBadge tone={stateTone}>{t(`bets.states.${bet.state}`)}</StatusBadge>
      {context ? <p className="min-w-0 break-words text-[#B6C2D4]">{context}</p> : null}
    </header>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
      <p className="min-w-0 break-words text-[#F8FAFC]">{t(ownOffer ? 'betSlip.yourOffer' : 'betSlip.offerBy', { name: bet.creatorName })}</p>
      {needsReview && wallet ? <p className="text-[#B6C2D4]">{t('bets.available')} <span className="font-semibold text-[#F8FAFC] tabular-nums">{formatPicklePoints(wallet.available)}</span></p> : null}
    </div>
    <div className="bet-pair-grid mt-4">
      <BetPairSummary names={ownOffer ? creatorPair : opposingPair} label={t(personal ? 'betSlip.youBack' : 'betSlip.opposingPair')} highlighted={personal} />
      <p className="bet-pair-versus px-3 text-xs font-semibold text-[#B6C2D4]">{t('common.vs')}</p>
      <BetPairSummary names={ownOffer ? opposingPair : creatorPair} label={otherName ? t('betSlip.namedBacks', { name: otherName }) : t('betSlip.opponentBacks')} />
    </div>
    <BetTerms stake={stake} profit={profit} personal={personal} />
    {bet.closeReason ? <p className="mt-3 text-xs text-[#B6C2D4]">{t(`bets.closeReasons.${bet.closeReason}`)}</p> : null}
    {needsReview ? <div className="mt-4">
      {!canReview && unavailableReason ? <p className="mb-3 text-xs text-[#B6C2D4]">{unavailableReason}</p> : null}
      {canReview && shortfall ? <p className="mb-3 text-sm font-medium text-[#FCA5A5]">{t('betSlip.shortfall', { amount: formatPicklePoints(shortfall) })}</p> : null}
      {canReview && !wallet ? <p className="mb-3 text-xs text-[#B6C2D4]">{t('betSlip.fundsUnavailable')}</p> : null}
      <Button type="button" variant="primary" size="lg" fullWidth disabled={pending || !canReview || !funded} onClick={onReview}>
        {t(!canReview ? 'betSlip.unavailable' : wallet && !funded ? 'betSlip.insufficient' : 'betSlip.reviewOffer')}
        {canReview && funded ? <span aria-hidden="true">→</span> : null}
      </Button>
    </div> : null}
    {bet.state === 'open' && ownOffer ? onCancel ? <Button type="button" variant="secondary" fullWidth disabled={pending} onClick={onCancel} className="mt-4">{t('bets.cancel')}</Button> : <p className="mt-4 text-xs text-[#B6C2D4]">{t('matchBets.yourOffer')}</p> : null}
  </article>
}
