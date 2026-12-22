import { useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { duelFixtureGameLabel } from '../lib/duelFixtureGames'
import { useAuth } from '../context/AuthContext'
import { useLeague } from '../context/LeagueContext'
import { useSeason } from '../context/SeasonContext'
import { useBetData } from '../hooks/useBets'
import { useMatches } from '../hooks/useMatches'
import { usePlayerPool } from '../hooks/usePlayerPool'
import { acceptBet, betErrorMessage, cancelBet, type PickleBet } from '../lib/betsApi'
import { formatPicklePoints, formatSignedPicklePoints } from '../lib/picklePoints'
import { canAcceptMatchOffer, hasBetFunds, matchBettingStatus } from '../lib/matchBetting'
import { useConfirm } from '../lib/confirmation'
import { ErrorState, PageHeader } from '../components/Layout'
import { BetSettlementReview } from '../components/BetSettlementReview'
import { BetOfferCard } from '../components/BetOfferCard'
import { BetHistoryCard } from '../components/BetHistoryCard'
import { summarizeBetHistory } from '../lib/betHistory'
import { BetAcceptanceDetails } from '../components/BetSlip'

const buttonClass = 'min-h-11 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-emerald-500 disabled:opacity-50'
export function BetsPage() {
  const { t, i18n } = useTranslation()
  const { user, isAdmin } = useAuth()
  const { league, leaguePath } = useLeague()
  const { selectedSeason } = useSeason()
  const { account, wallet, bets, history } = useBetData()
  const matches = useMatches()
  const pool = usePlayerPool()
  const client = useQueryClient()
  const confirm = useConfirm()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'mine' ? 'mine' : params.get('tab') === 'history' ? 'history' : 'open'
  const acceptRequests = useRef(new Map<string,string>())
  const playerId = account.data?.playerId
  const activeMember = pool.data?.some(p => p.id === playerId && p.status === 'active')
  const canBet = !!playerId && activeMember && league.status === 'active' && selectedSeason?.status === 'active' && !wallet.isError
  const matchesById = new Map((matches.data ?? []).map(match => [match.id, match]))
  const twoGameSeason = selectedSeason?.duel_draft_plan?.settings.gamesPerFixture === 2
  function gameLabel(matchId: string) {
    const match = matchesById.get(matchId)
    return twoGameSeason && match ? duelFixtureGameLabel(t, match, 2) : null
  }
  function offerContext(bet: PickleBet) {
    if (bet.seasonId !== selectedSeason?.id) return undefined
    return [selectedSeason.name, gameLabel(bet.matchId)].filter(Boolean).join(' · ')
  }
  const canReviewOffer = (bet: PickleBet) => canBet && bet.creatorId !== playerId && bet.state === 'open'
    && canAcceptMatchOffer(matchesById.get(bet.matchId), bet.creatorSide, playerId)
  const refresh = async () => { await Promise.all(['bets','pickle-points','matches'].map(key=>client.invalidateQueries({queryKey:[key]}))) }
  const action = useMutation({ mutationFn: async ({bet,cancel}:{bet:PickleBet;cancel:boolean}) => {
    if (cancel) { await cancelBet(bet.id); return }
    if (!canReviewOffer(bet)) throw new Error(t('matchBets.closed'))
    if (!hasBetFunds(wallet.data?.available, bet.acceptorStake)) throw new Error(t('matchBets.insufficient'))
    let id=acceptRequests.current.get(bet.id)
    if(!id){id=crypto.randomUUID();acceptRequests.current.set(bet.id,id)}
    await acceptBet(bet.id,id)
  }, onSuccess: refresh })
  async function reviewOffer(bet: PickleBet) {
    if (action.isPending || !canReviewOffer(bet) || !hasBetFunds(wallet.data?.available, bet.acceptorStake)) return
    const message = [gameLabel(bet.matchId), t('betSlip.reviewTerms')].filter(Boolean).join('\n')
    if (await confirm(message, { title: t('betSlip.reviewTitle'), confirmLabel: t('betSlip.acceptOffer'), details: <BetAcceptanceDetails bet={bet} /> })) {
      action.mutate({ bet, cancel: false })
    }
  }
  const pendingStates = ['open','accepted','review']
  const historySummaries = summarizeBetHistory(tab === 'history' ? history.data ?? [] : [])
  const filtered = (bets.data ?? []).filter(b => tab==='open' ? b.state==='open' && b.seasonId===selectedSeason?.id
    : tab==='mine' ? (b.creatorId===playerId || b.acceptorId===playerId) && pendingStates.includes(b.state)
    : (b.creatorId===playerId || b.acceptorId===playerId) && !pendingStates.includes(b.state))
  const shown = tab === 'history' ? filtered.toSorted((a, b) => {
    const aDate = historySummaries.get(a.id)?.settledAt ?? a.createdAt
    const bDate = historySummaries.get(b.id)?.settledAt ?? b.createdAt
    return bDate.localeCompare(aDate)
  }) : filtered
  if (!user) return <><PageHeader title={t('bets.title')} subtitle={t('bets.description')} /><p className="mb-3 text-slate-300">{t('bets.loginHelp')}</p><div className="flex flex-wrap gap-3"><Link className={buttonClass+' inline-flex items-center'} to={leaguePath('/login')}>{t('auth.signIn')}</Link><Link className="inline-flex min-h-11 items-center rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 font-bold text-emerald-300 hover:bg-slate-800" to={leaguePath('/signup')}>{t('auth.signUp')}</Link></div></>
  return <div>
    <PageHeader title={t('bets.title')} subtitle={t('bets.description')} />
    {account.isLoading ? <p className="text-slate-400">{t('common.loading')}</p> : account.error ? <ErrorState message={betErrorMessage(account.error, t)} /> : !account.data ? <p className="mb-4 rounded-xl border border-amber-400/35 bg-amber-950/45 p-4 text-sm text-amber-200">{t('bets.unlinked')}</p> : <p className="mb-3 text-sm font-semibold text-emerald-300">{account.data.name}</p>}
    {wallet.isLoading && playerId ? <p className="text-slate-400">{t('common.loading')}</p> : wallet.error ? <ErrorState message={betErrorMessage(wallet.error, t)} /> : wallet.data ? <>
      <dl className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{(['balance','reserved','available','owed'] as const).map(key=><div key={key} className="rounded-xl border border-slate-700/80 bg-[#0b111e] p-3"><dt className="text-xs text-slate-400">{t(`bets.${key}`)}</dt><dd className="mt-1 break-words font-bold text-white">{formatPicklePoints(wallet.data[key])}</dd></div>)}</dl>
      <p className="mb-4 text-xs text-slate-400">{t('bets.walletHelp')}</p>
    </> : null}
    {playerId && pool.isSuccess && !activeMember ? <p className="mb-4 text-sm text-amber-300">{t('bets.inactive')}</p> : null}
    {canBet && tab !== 'history' ? <section className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700/80 bg-[#0b111e] p-4 shadow-md">
      <div><h2 className="font-semibold text-white">{t('matchBets.startTitle')}</h2><p className="mt-1 text-sm text-slate-400">{t('matchBets.startHelp')}</p></div>
      <Link to={leaguePath('/matches?betting=open')} className={buttonClass+' inline-flex items-center justify-center'}>{t('bets.create')}</Link>
    </section> : null}
    <nav className="mb-4 flex flex-wrap gap-2" aria-label={t('bets.views')}>{(['open','mine','history'] as const).map(view=><button key={view} type="button" aria-pressed={tab===view} onClick={()=>setParams({tab:view})} className={`min-h-11 rounded-lg px-4 text-sm font-bold transition-colors ${tab===view?'bg-emerald-600 text-white':'border border-slate-700/80 bg-[#0b111e] text-slate-300 hover:bg-slate-800 hover:text-white'}`}>{t(`bets.${view}`)}</button>)}</nav>
    {bets.isLoading || (tab === 'history' && history.isLoading) ? <p role="status" className="text-slate-400">{t('common.loading')}</p> : bets.error || (tab === 'history' && history.error) ? <ErrorState message={betErrorMessage(bets.error ?? history.error, t)}/> : <div className="grid items-start gap-3 md:grid-cols-2">{!shown.length ? <p className="text-sm text-slate-400">{t(tab === 'history' ? 'betHistory.empty' : 'bets.empty')}</p> : shown.map(b => tab === 'history' && playerId ? <BetHistoryCard
      key={b.id} bet={b} playerId={playerId} summary={historySummaries.get(b.id)}
      seasonName={offerContext(b)}
    /> : <BetOfferCard
      key={b.id} bet={b} playerId={playerId} wallet={wallet.data} pending={action.isPending}
      canReview={canReviewOffer(b)}
      context={offerContext(b)}
      unavailableReason={t(!playerId ? 'bets.unlinked' : !activeMember ? 'bets.inactive' : matchesById.has(b.matchId) && matchBettingStatus(matchesById.get(b.matchId)!) === 'open' ? 'matchBets.ownSideOnly' : 'matchBets.closed')}
      onReview={() => { void reviewOffer(b) }}
      onCancel={() => action.mutate({ bet: b, cancel: true })}
    />)}</div>}
    {action.error ? <ErrorState message={betErrorMessage(action.error, t)}/> : null}
    {tab==='history' && playerId && !!history.data?.length && !history.error ? <details className="mt-6 rounded-xl border border-slate-700/80 bg-[#0b111e] p-4"><summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-emerald-300">{t('bets.transactions')}</summary><ul className="mt-3 space-y-2">{history.data.map(item => { const isPayout = item.kind === 'payout' || item.kind === 'payout_reversal'; return <li key={item.id} className="flex flex-wrap justify-between gap-2 rounded-lg border border-slate-800 bg-[#070a12]/80 p-3 text-sm text-slate-200"><div><p>{t(`bets.kinds.${item.kind}`)}{item.seasonName ? ` · ${item.seasonName}` : ''}</p><p className="mt-1 text-xs text-slate-400">{new Date(item.createdAt).toLocaleString(i18n.language)}{item.revision ? ` · ${t('bets.revision',{number:item.revision})}`:''}{item.reason && (isPayout || item.reason!=='confirmed')?` · ${item.reason}`:''}</p></div><strong className="text-emerald-300">{formatSignedPicklePoints(item.amount, isPayout ? 6 : 2)}</strong></li> })}</ul></details> : null}
    {isAdmin && tab !== 'history' && selectedSeason?.status==='active' ? <section className="mt-6"><h2 className="mb-3 text-lg font-bold text-white">{t('bets.adminReview')}</h2><p className="mb-3 text-sm text-slate-400">{t('bets.reviewHelp')}</p><div className="space-y-3">{(matches.data??[]).filter(m=>(m.status==='completed' || m.status==='forfeit') && bets.data?.some(b=>b.matchId===m.id && ['review','settled','refunded'].includes(b.state))).map(m=><BetSettlementReview key={m.id} match={m} gameLabel={gameLabel(m.id)}/>)}</div></section> : null}
  </div>
}
