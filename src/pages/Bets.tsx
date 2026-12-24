import { useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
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
import { ButtonLink, Card, EmptyPanel, LoadingPanel, NoticeBanner, SectionHeader, SegmentedControl } from '../components/ui'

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
  const acceptRequests = useRef(new Map<string, string>())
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
  const refresh = async () => { await Promise.all(['bets', 'pickle-points', 'matches'].map(key => client.invalidateQueries({ queryKey: [key] }))) }
  const action = useMutation({
    mutationFn: async ({ bet, cancel }: { bet: PickleBet; cancel: boolean }) => {
      if (cancel) { await cancelBet(bet.id); return }
      if (!canReviewOffer(bet)) throw new Error(t('matchBets.closed'))
      if (!hasBetFunds(wallet.data?.available, bet.acceptorStake)) throw new Error(t('matchBets.insufficient'))
      let id = acceptRequests.current.get(bet.id)
      if (!id) { id = crypto.randomUUID(); acceptRequests.current.set(bet.id, id) }
      await acceptBet(bet.id, id)
    },
    onSuccess: refresh,
  })
  async function reviewOffer(bet: PickleBet) {
    if (action.isPending || !canReviewOffer(bet) || !hasBetFunds(wallet.data?.available, bet.acceptorStake)) return
    const message = [gameLabel(bet.matchId), t('betSlip.reviewTerms')].filter(Boolean).join('\n')
    if (await confirm(message, { title: t('betSlip.reviewTitle'), confirmLabel: t('betSlip.acceptOffer'), details: <BetAcceptanceDetails bet={bet} /> })) {
      action.mutate({ bet, cancel: false })
    }
  }
  const pendingStates = ['open', 'accepted', 'review']
  const historySummaries = summarizeBetHistory(tab === 'history' ? history.data ?? [] : [])
  const filtered = (bets.data ?? []).filter(b => tab === 'open' ? b.state === 'open' && b.seasonId === selectedSeason?.id
    : tab === 'mine' ? (b.creatorId === playerId || b.acceptorId === playerId) && pendingStates.includes(b.state)
      : (b.creatorId === playerId || b.acceptorId === playerId) && !pendingStates.includes(b.state))
  const shown = tab === 'history' ? filtered.toSorted((a, b) => {
    const aDate = historySummaries.get(a.id)?.settledAt ?? a.createdAt
    const bDate = historySummaries.get(b.id)?.settledAt ?? b.createdAt
    return bDate.localeCompare(aDate)
  }) : filtered

  if (!user) {
    return (
      <div className="space-y-6">
        <PageHeader title={t('bets.title')} subtitle={t('bets.description')} />
        <Card tone="default" className="space-y-4">
          <p className="text-sm text-[#B6C2D4]">{t('bets.loginHelp')}</p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink variant="primary" size="lg" to={leaguePath('/login')}>
              {t('auth.signIn')}
            </ButtonLink>
            <ButtonLink variant="secondary" size="md" to={leaguePath('/signup')}>
              {t('auth.signUp')}
            </ButtonLink>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t('bets.title')} subtitle={t('bets.description')} />

      {account.isLoading ? (
        <LoadingPanel label={t('common.loading')} />
      ) : account.error ? (
        <ErrorState message={betErrorMessage(account.error, t)} />
      ) : !account.data ? (
        <NoticeBanner tone="warning">{t('bets.unlinked')}</NoticeBanner>
      ) : (
        <p className="text-sm font-bold text-[#34D399]">{account.data.name}</p>
      )}

      {wallet.isLoading && playerId ? (
        <LoadingPanel label={t('common.loading')} />
      ) : wallet.error ? (
        <ErrorState message={betErrorMessage(wallet.error, t)} />
      ) : wallet.data ? (
        <div className="space-y-2">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(['balance', 'reserved', 'available', 'owed'] as const).map(key => (
              <div key={key} className="rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-4 shadow-sm">
                <dt className="text-xs font-semibold uppercase tracking-wider text-[#B6C2D4]">{t(`bets.${key}`)}</dt>
                <dd className="mt-1.5 break-words text-xl font-extrabold text-[#F8FAFC] tabular-nums">{formatPicklePoints(wallet.data[key])}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-[#B6C2D4]">{t('bets.walletHelp')}</p>
        </div>
      ) : null}

      {playerId && pool.isSuccess && !activeMember ? (
        <NoticeBanner tone="warning">{t('bets.inactive')}</NoticeBanner>
      ) : null}

      {canBet && tab !== 'history' ? (
        <Card as="section" tone="accent" className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="ds-card-title">{t('matchBets.startTitle')}</h2>
            <p className="mt-1 text-sm text-[#B6C2D4]">{t('matchBets.startHelp')}</p>
          </div>
          <ButtonLink to={leaguePath('/matches?betting=open')} variant="primary" size="lg" showArrow className="w-full shrink-0 sm:w-auto">
            {t('bets.create')}
          </ButtonLink>
        </Card>
      ) : null}

      <nav aria-label={t('bets.views')}>
        <SegmentedControl<'open' | 'mine' | 'history'>
          ariaLabel={t('bets.views')}
          value={tab}
          onValueChange={(view) => setParams({ tab: view })}
          fullWidth={false}
          className="w-full sm:w-auto sm:min-w-96"
          options={[
            { value: 'open', label: t('bets.open') },
            { value: 'mine', label: t('bets.mine') },
            { value: 'history', label: t('bets.history') },
          ]}
        />
      </nav>

      {bets.isLoading || (tab === 'history' && history.isLoading) ? (
        <LoadingPanel label={t('common.loading')} />
      ) : bets.error || (tab === 'history' && history.error) ? (
        <ErrorState message={betErrorMessage(bets.error ?? history.error, t)} />
      ) : !shown.length ? (
        <EmptyPanel title={t(tab === 'history' ? 'betHistory.empty' : 'bets.empty')} />
      ) : (
        <div className="grid items-start gap-4 md:grid-cols-2">
          {shown.map(b => tab === 'history' && playerId ? (
            <BetHistoryCard
              key={b.id}
              bet={b}
              playerId={playerId}
              summary={historySummaries.get(b.id)}
              seasonName={offerContext(b)}
            />
          ) : (
            <BetOfferCard
              key={b.id}
              bet={b}
              playerId={playerId}
              wallet={wallet.data}
              pending={action.isPending}
              canReview={canReviewOffer(b)}
              context={offerContext(b)}
              unavailableReason={t(!playerId ? 'bets.unlinked' : !activeMember ? 'bets.inactive' : matchesById.has(b.matchId) && matchBettingStatus(matchesById.get(b.matchId)!) === 'open' ? 'matchBets.ownSideOnly' : 'matchBets.closed')}
              onReview={() => { void reviewOffer(b) }}
              onCancel={() => action.mutate({ bet: b, cancel: true })}
            />
          ))}
        </div>
      )}

      {action.error ? <ErrorState message={betErrorMessage(action.error, t)} /> : null}

      {tab === 'history' && playerId && !!history.data?.length && !history.error ? (
        <details className="rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-4">
          <summary className="min-h-11 cursor-pointer content-center text-sm font-bold text-[#34D399]">{t('bets.transactions')}</summary>
          <ul className="mt-3 space-y-2">
            {history.data.map(item => {
              const isPayout = item.kind === 'payout' || item.kind === 'payout_reversal'
              return (
                <li key={item.id} className="flex flex-wrap justify-between gap-2 rounded-xl border border-[#2B3D58] bg-[#0B1422] p-3.5 text-sm text-[#F8FAFC]">
                  <div>
                    <p className="font-semibold">{t(`bets.kinds.${item.kind}`)}{item.seasonName ? ` · ${item.seasonName}` : ''}</p>
                    <p className="mt-1 text-xs text-[#B6C2D4]">{new Date(item.createdAt).toLocaleString(i18n.language)}{item.revision ? ` · ${t('bets.revision', { number: item.revision })}` : ''}{item.reason && (isPayout || item.reason !== 'confirmed') ? ` · ${item.reason}` : ''}</p>
                  </div>
                  <strong className="font-extrabold text-[#34D399] tabular-nums">{formatSignedPicklePoints(item.amount, isPayout ? 6 : 2)}</strong>
                </li>
              )
            })}
          </ul>
        </details>
      ) : null}

      {isAdmin && tab !== 'history' && selectedSeason?.status === 'active' ? (
        <section className="space-y-4">
          <SectionHeader title={t('bets.adminReview')} subtitle={t('bets.reviewHelp')} className="mb-0" />
          <div className="space-y-3">
            {(matches.data ?? []).filter(m => (m.status === 'completed' || m.status === 'forfeit') && bets.data?.some(b => b.matchId === m.id && ['review', 'settled', 'refunded'].includes(b.state))).map(m => (
              <BetSettlementReview key={m.id} match={m} gameLabel={gameLabel(m.id)} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}
