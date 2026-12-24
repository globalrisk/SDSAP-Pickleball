import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { acceptBet, betErrorMessage, createBet, isBetStake, type PickleBet, type PickleWallet } from '../lib/betsApi'
import { formatPicklePoints } from '../lib/picklePoints'
import { resolveMatchLineups } from '../lib/playerMatches'
import { canAcceptMatchOffer, hasBetFunds, matchBettingSides, matchBettingStatus } from '../lib/matchBetting'
import { calculateMatchProbability } from '../lib/matchProbability'
import { useConfirm } from '../lib/confirmation'
import type { MatchWithTeams, PoolPlayer } from '../types'
import { ErrorState } from './Layout'
import { BetOfferCard } from './BetOfferCard'
import { BetAcceptanceDetails, BetPairSummary, BetTerms } from './BetSlip'
import { Button, SegmentedControl, TextInput } from './ui'

export function MatchBetPanel({ match, playerId, wallet, pool, offers, view, onViewChange, onCreated, eligible }: {
  match: MatchWithTeams; playerId?: string; wallet?: PickleWallet; pool: PoolPlayer[]; offers: PickleBet[]
  view: 'offer' | 'offers'; onViewChange: (view: 'offer' | 'offers') => void; eligible: boolean
  onCreated: () => void
}) {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const client = useQueryClient()
  const [selectedSideId, setSideId] = useState('')
  const allowedSides = matchBettingSides(match, playerId)
  const sideId = allowedSides.length === 1 ? allowedSides[0]! : selectedSideId
  const [stake, setStake] = useState('1000')
  const [differentStake, setDifferentStake] = useState(false)
  const [opponentStake, setOpponentStake] = useState('1000')
  const requestId = useRef(crypto.randomUUID())
  const acceptIds = useRef(new Map<string, string>())
  const { homeIds, awayIds } = resolveMatchLineups(match)
  const names = (ids: string[]) => ids.map(id => pool.find(p => p.id === id)?.name
    ?? [...(match.home_team.players ?? []), ...(match.away_team.players ?? [])].find(p => p.pool_player_id === id)?.name
    ?? t('personal.unknownPlayer'))
  const homeNames = names(homeIds)
  const awayNames = names(awayIds)
  const otherStake = differentStake ? opponentStake : stake
  const status = matchBettingStatus(match)
  const probability = calculateMatchProbability(match.home_team, match.away_team)
  const valid = isBetStake(stake) && isBetStake(otherStake)
  const funded = hasBetFunds(wallet?.available, stake)
  const refresh = () => Promise.all(['bets', 'pickle-points', 'matches'].map(key => client.invalidateQueries({ queryKey: [key] })))
  const offer = useMutation({
    mutationFn: async () => {
      if (!eligible || status !== 'open' || !allowedSides.includes(sideId) || !valid) throw new Error(t('bets.invalidStake'))
      if (!funded) throw new Error(t('matchBets.insufficient'))
      await createBet(match.id, sideId, stake, otherStake, requestId.current)
    },
    onSuccess: async () => {
      requestId.current = crypto.randomUUID()
      onCreated()
      await refresh()
    },
  })
  const acceptance = useMutation({
    mutationFn: async (bet: PickleBet) => {
      if (!eligible || !canAcceptMatchOffer(match, bet.creatorSide, playerId) || bet.creatorId === playerId || bet.state !== 'open' || bet.matchId !== match.id) throw new Error(t('matchBets.closed'))
      if (!hasBetFunds(wallet?.available, bet.acceptorStake)) throw new Error(t('matchBets.insufficient'))
      let id = acceptIds.current.get(bet.id)
      if (!id) { id = crypto.randomUUID(); acceptIds.current.set(bet.id, id) }
      await acceptBet(bet.id, id)
    },
    onSuccess: refresh,
  })
  const pending = offer.isPending || acceptance.isPending
  async function reviewCreation() {
    if (pending || !eligible || status !== 'open' || !allowedSides.includes(sideId) || !valid || !funded) return
    const terms = t('bets.offerConfirm', { stake: formatPicklePoints(stake), other: formatPicklePoints(otherStake) })
    if (await confirm(terms, { title: t('betSlip.reviewCreate'), confirmLabel: t('bets.create'), details: <>
      <BetPairSummary names={sideId === match.home_team_id ? homeNames : awayNames} label={t('betSlip.youBack')} highlighted />
      <BetTerms stake={stake} profit={otherStake} />
    </> })) offer.mutate()
  }
  async function reviewAcceptance(bet: PickleBet) {
    if (pending || !eligible || bet.creatorId === playerId || bet.state !== 'open' || bet.matchId !== match.id || !canAcceptMatchOffer(match, bet.creatorSide, playerId) || !hasBetFunds(wallet?.available, bet.acceptorStake)) return
    if (await confirm(t('betSlip.reviewTerms'), { title: t('betSlip.reviewTitle'), confirmLabel: t('betSlip.acceptOffer'), details: <BetAcceptanceDetails bet={bet} /> })) acceptance.mutate(bet)
  }
  function changeTerms() { requestId.current = crypto.randomUUID(); offer.reset() }
  return <section id={`match-bets-${match.id}`} className="mt-4 rounded-2xl border border-[#64748B]/50 bg-[#19283D] p-4 text-[#F8FAFC] sm:p-5" aria-label={t('matchBets.panel')}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="ds-card-title text-[#F8FAFC]">{t('matchBets.panel')}</h3>
      <p className="text-sm text-[#B6C2D4]">{t('bets.available')}: <strong className="font-bold text-[#34D399] tabular-nums">{wallet ? formatPicklePoints(wallet.available) : '—'}</strong></p>
    </div>
    <div className="my-4">
      <SegmentedControl<'offer' | 'offers'>
        ariaLabel={t('matchBets.views')}
        value={view}
        onValueChange={value => { if (!pending) onViewChange(value) }}
        fullWidth
        options={[
          { value: 'offer', label: t('bets.create'), disabled: pending },
          { value: 'offers', label: t('matchBets.offers', { count: offers.length }), disabled: pending },
        ]}
      />
    </div>
    {offer.isPending ? <p role="status" className="mb-3 text-sm font-semibold text-[#34D399]">{t('bets.creating')}</p> : null}
    {status !== 'open' ? <p className="text-sm text-amber-200">{t('matchBets.closed')}</p> : allowedSides.length === 1 ? <p className="mb-3 text-sm text-amber-200">{t('matchBets.ownSideOnly')}</p> : null}
    {view === 'offer' ? <form onSubmit={event => { event.preventDefault(); void reviewCreation() }}>
      <fieldset disabled={pending || !eligible || status !== 'open'}>
        <legend className="mb-2 text-sm font-semibold text-[#F8FAFC]">{t('bets.backSide')}</legend>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {[{ id: match.home_team_id, names: homeNames, chance: probability?.home }, { id: match.away_team_id, names: awayNames, chance: probability ? 1 - probability.home : undefined }].map(side => <button key={side.id} type="button" disabled={!allowedSides.includes(side.id)} aria-pressed={sideId === side.id} onClick={() => { setSideId(side.id); changeTerms() }} className={`ds-interactive min-h-20 min-w-0 rounded-xl border p-3.5 text-left ${sideId === side.id ? 'border-[#34D399] bg-[#0B2320] ring-1 ring-[#34D399]' : 'border-[#64748B]/70 bg-[#111C2E] hover:border-[#94A3B8] hover:bg-[#263750]'} disabled:cursor-not-allowed disabled:opacity-45`}>
            <span className={`mb-2 block text-xs font-semibold ${sideId === side.id ? 'text-[#34D399]' : 'text-[#B6C2D4]'}`}>{t(sideId === side.id ? 'betSlip.youBack' : 'matchBets.backPair')}{sideId === side.id ? <span aria-hidden="true"> ✓</span> : null}</span>
            {side.names.map((name, index) => <span key={index} className="block font-semibold text-[#F8FAFC] [overflow-wrap:anywhere]">{name}</span>)}
            {side.chance != null ? <span className="mt-2 block text-xs text-[#B6C2D4]">{t('matchBets.chance', { percent: Math.round(side.chance * 100) })}</span> : null}
          </button>)}
        </div>
        <label className="mt-4 block text-sm font-semibold text-[#F8FAFC]" htmlFor={`bet-stake-${match.id}`}>{t('bets.yourStake')}</label>
        <TextInput id={`bet-stake-${match.id}`} type="number" min="1000" max="1000000000000" step="1000" required value={stake} onChange={event => { setStake(event.target.value); changeTerms() }} className="mt-1.5" />
        {!differentStake ? <p className="mt-2 text-xs text-[#B6C2D4]">{t('matchBets.equalStake')}</p> : null}
        <details className="mt-3 rounded-xl border border-[#2B3D58] bg-[#111C2E] px-3.5">
          <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-[#34D399]">{t('betSlip.customTerms')}{differentStake ? <span aria-hidden="true"> · ✓</span> : null}</summary>
          <div className="pb-3.5">
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-[#F8FAFC]"><input type="checkbox" checked={differentStake} onChange={event => { setDifferentStake(event.target.checked); if (event.target.checked) setOpponentStake(stake); changeTerms() }} className="size-5 accent-[#34D399]" />{t('matchBets.differentStake')}</label>
            {differentStake ? <label className="mt-2 block text-sm font-semibold text-[#F8FAFC]">{t('bets.otherStake')}<TextInput type="number" min="1000" max="1000000000000" step="1000" required value={opponentStake} onChange={event => { setOpponentStake(event.target.value); changeTerms() }} className="mt-1.5" /></label> : null}
          </div>
        </details>
        <p className="mt-3 text-xs text-[#B6C2D4]">{t('bets.stakeHelp')}</p>
        {valid ? <BetTerms stake={stake} profit={otherStake} showStake={false} live /> : null}
        {valid && wallet && !funded ? <p role="alert" className="mt-3 text-sm font-medium text-[#FCA5A5]">{t('matchBets.insufficient')}</p> : null}
        <Button type="submit" variant="primary" size="lg" fullWidth disabled={!allowedSides.includes(sideId) || !valid || !funded} className="mt-4">{t('betSlip.reviewCreate')}</Button>
      </fieldset>
    </form> : <div className="space-y-3">
      {!offers.length ? <p className="text-sm text-[#B6C2D4]">{t('matchBets.noOffers')}</p> : offers.map(bet => <BetOfferCard
        key={bet.id} bet={bet} playerId={playerId} wallet={wallet} pending={pending}
        canReview={eligible && canAcceptMatchOffer(match, bet.creatorSide, playerId)}
        unavailableReason={t(!eligible ? 'bets.inactive' : status === 'closed' ? 'matchBets.closed' : 'matchBets.ownSideOnly')}
        onReview={() => { void reviewAcceptance(bet) }}
      />)}
    </div>}
    {offer.error ? <div className="mt-3"><ErrorState message={betErrorMessage(offer.error, t)} /></div> : null}
    {acceptance.error ? <div className="mt-3"><ErrorState message={betErrorMessage(acceptance.error, t)} /></div> : null}
  </section>
}
