import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { useConfirm } from '../lib/confirmation'
import { formatPicklePoints } from '../lib/picklePoints'
import {
  fetchPicklePayoutHistory,
  undoPicklePayout,
  type PicklePayoutCursor,
  type PicklePayoutHistoryItem,
  type PicklePayoutStatusFilter,
  type PicklePayoutUndoReceipt,
} from '../lib/picklePointsApi'

type UndoRequest = { id: string; reason: string | null }
const points = (value: string) => formatPicklePoints(value, 6)
const inputClass = 'mt-1 block min-h-11 w-full rounded-lg border border-slate-700 bg-[#070a12] px-3 py-2 text-sm text-white placeholder:text-slate-500'

function readPendingUndo(key: string): UndoRequest | null {
  try {
    const stored = sessionStorage.getItem(key)
    return stored ? (JSON.parse(stored) as UndoRequest) : null
  } catch {
    return null
  }
}

function PayoutHistoryItemCard({
  item,
  adminId,
  showPlayerName,
  onUndone,
}: {
  item: PicklePayoutHistoryItem
  adminId: string
  showPlayerName: boolean
  onUndone: (receipt: PicklePayoutUndoReceipt, playerName: string) => void
}) {
  const { t, i18n } = useTranslation()
  const { league } = useLeague()
  const client = useQueryClient()
  const confirm = useConfirm()
  const storageKey = `pickle-payout-undo:${adminId}:${league.id}:${item.id}`
  const submitting = useRef(false)
  const [pending, setPending] = useState<UndoRequest | null>(() => (item.reversal ? null : readPendingUndo(storageKey)))
  const [open, setOpen] = useState(() => !item.reversal && !!readPendingUndo(storageKey))
  const [reason, setReason] = useState(pending?.reason ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function savePending(request: UndoRequest | null) {
    setPending(request)
    try {
      if (request) sessionStorage.setItem(storageKey, JSON.stringify(request))
      else sessionStorage.removeItem(storageKey)
    } catch {
      // The open form can still retry in browsers that block session storage.
    }
  }

  async function submitUndo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || item.reversal) return
    submitting.current = true
    setBusy(true)
    setError(null)
    try {
      let request = pending
      if (!request) {
        const note = reason.trim() || null
        const approved = await confirm(
          t('picklePayout.undoReview', {
            amount: points(item.amount),
            player: item.playerName,
            league: league.name,
          }),
          {
            title: t('picklePayout.undoReviewTitle'),
            confirmLabel: t('picklePayout.undoConfirm'),
            tone: 'danger',
            details: note ? <p className="break-words text-sm text-slate-300">{note}</p> : undefined,
          },
        )
        if (!approved) return
        request = { id: crypto.randomUUID(), reason: note }
        savePending(request)
      }
      const saved = await undoPicklePayout(league.id, item.id, request.reason, request.id)
      savePending(null)
      setOpen(false)
      setReason('')
      onUndone(saved, item.playerName)
      void client.invalidateQueries({ queryKey: ['pickle-points', 'league-leaderboard', league.id] })
      void client.invalidateQueries({ queryKey: ['bets'] })
    } catch (failure) {
      const message = failure && typeof failure === 'object' && 'message' in failure ? String(failure.message) : ''
      const code = /^(PAYOUT_(?:NOT_FOUND|REVERSED|REQUEST|REASON)|BET_ADMIN):/.exec(message)?.[1]
      if (code) {
        savePending(null)
        setError(t(`picklePayout.errors.${code}`))
        void client.invalidateQueries({ queryKey: ['bets'] })
      } else {
        setError(t('picklePayout.undoRetryHelp'))
      }
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  const isUndone = item.reversal !== null

  return (
    <li className={`rounded-xl border p-3.5 transition-colors ${isUndone ? 'border-slate-800/80 bg-[#070a12]/60 text-slate-300' : 'border-slate-700/75 bg-[#0b111e] text-slate-100'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {showPlayerName ? (
              <span className="break-words text-sm font-bold text-white">
                {item.playerName}
                {item.playerStatus === 'inactive' ? (
                  <span className="ml-1.5 text-xs font-normal text-slate-400">{t('rankings.inactive')}</span>
                ) : null}
              </span>
            ) : (
              <span className="text-xs font-semibold text-slate-300">
                {new Date(item.createdAt).toLocaleString(i18n.language)}
              </span>
            )}
            {isUndone ? (
              <span className="inline-flex items-center rounded-full border border-amber-400/40 bg-amber-950/60 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                {t('picklePayout.history.undoneBadge')}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {showPlayerName ? `${new Date(item.createdAt).toLocaleString(i18n.language)} · ` : ''}
            {t('picklePayout.history.byAdmin', { admin: item.adminName })}
          </p>
        </div>
        <strong className={`shrink-0 text-sm font-extrabold tabular-nums ${isUndone ? 'text-slate-400 line-through' : 'text-emerald-300'}`}>
          -{points(item.amount)}
        </strong>
      </div>

      <p className="mt-2 text-xs text-slate-400">
        {t('picklePayout.history.balanceTransition', {
          before: points(item.balanceBefore),
          after: points(item.balanceAfter),
        })}
      </p>
      {item.reason ? <p className="mt-1 break-words text-xs text-slate-200">{item.reason}</p> : null}

      {item.reversal ? (
        <div className="mt-2.5 rounded-lg border border-amber-400/25 bg-amber-950/30 px-3 py-2 text-xs text-amber-100/90">
          <p>
            {t('picklePayout.history.undoneDetail', {
              date: new Date(item.reversal.createdAt).toLocaleString(i18n.language),
              admin: item.reversal.adminName,
              balanceAfter: points(item.reversal.balanceAfter),
            })}
          </p>
          {item.reversal.reason ? <p className="mt-1 break-words text-amber-200">{item.reversal.reason}</p> : null}
        </div>
      ) : (
        <div className="mt-2.5">
          {!open ? (
            <button
              type="button"
              onClick={() => { setError(null); setOpen(true) }}
              className="min-h-11 rounded-lg border border-rose-400/35 bg-rose-950/40 px-3 text-xs font-bold text-rose-200 transition-colors hover:bg-rose-900/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              {t('picklePayout.undoAction')}
            </button>
          ) : (
            <form onSubmit={(event) => void submitUndo(event)} className="mt-2 space-y-2.5 rounded-lg border border-rose-400/25 bg-[#070a12]/90 p-3">
              <label className="block text-xs font-semibold text-slate-200">
                {t('picklePayout.undoReason')}
                <input
                  className={inputClass}
                  value={reason}
                  disabled={busy || !!pending}
                  onChange={(event) => setReason(event.target.value)}
                  maxLength={240}
                  placeholder={t('picklePayout.undoReasonPlaceholder')}
                />
              </label>
              {error ? <p role="alert" className="text-xs text-rose-400">{error}</p> : null}
              {pending && !busy && !error ? <p className="text-xs text-slate-400">{t('picklePayout.undoRetryHelp')}</p> : null}
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-11 rounded-lg bg-rose-600 px-3.5 text-xs font-bold text-white transition-colors hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {t(busy ? 'picklePayout.working' : pending ? 'picklePayout.undoRetry' : 'picklePayout.undoReviewTitle')}
                </button>
                {!pending ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => { setOpen(false); setError(null); setReason('') }}
                    className="min-h-11 rounded-lg border border-slate-700 bg-slate-900 px-3.5 text-xs font-bold text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-50"
                  >
                    {t('common.cancel')}
                  </button>
                ) : null}
              </div>
            </form>
          )}
        </div>
      )}
    </li>
  )
}

export function PicklePayoutHistory({
  mode,
  adminId,
  playerId,
  players = [],
}: {
  mode: 'league' | 'player'
  adminId: string
  playerId?: string
  players?: { id: string; name: string; status: string }[]
}) {
  const { t } = useTranslation()
  const { league } = useLeague()
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('')
  const [statusFilter, setStatusFilter] = useState<PicklePayoutStatusFilter>('all')
  const [undoBanner, setUndoBanner] = useState<string | null>(null)

  const effectivePlayerId = mode === 'player' ? (playerId ?? null) : (selectedPlayerId || null)
  const effectiveStatus: PicklePayoutStatusFilter = mode === 'player' ? 'all' : statusFilter
  const pageSize = mode === 'player' ? 5 : 25

  const sortedPlayers = useMemo(
    () => [...players].sort((a, b) => a.name.localeCompare(b.name)),
    [players],
  )

  const history = useInfiniteQuery({
    queryKey: ['bets', 'payout-history', league.id, adminId, effectivePlayerId ?? 'all', effectiveStatus, pageSize],
    queryFn: ({ pageParam }) =>
      fetchPicklePayoutHistory(league.id, {
        playerId: effectivePlayerId,
        status: effectiveStatus,
        limit: pageSize,
        cursor: pageParam,
      }),
    initialPageParam: null as PicklePayoutCursor | null,
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.nextCursor : undefined),
    refetchOnWindowFocus: 'always',
  })

  const pages = history.data?.pages ?? []
  const summary = pages[0]?.summary
  const items = pages.flatMap((page) => page.items)

  const handleUndone = (receipt: PicklePayoutUndoReceipt, playerName: string) => {
    setUndoBanner(t('picklePayout.undoneBanner', { amount: points(receipt.amount), player: playerName }))
  }

  return (
    <section
      aria-label={t(mode === 'player' ? 'picklePayout.history.playerTitle' : 'picklePayout.history.title')}
      className={mode === 'player' ? 'mt-4 border-t border-slate-800 pt-3' : 'space-y-4'}
    >
      {mode === 'player' ? (
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-200">{t('picklePayout.history.playerTitle')}</h3>
          {summary && summary.activeCount > 0 ? (
            <span className="text-xs font-semibold text-emerald-300">
              {t('picklePayout.history.netPaidInline', { amount: points(summary.netPaidOut) })}
            </span>
          ) : null}
        </div>
      ) : (
        <>
          {summary ? (
            <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <div className="col-span-2 rounded-xl border border-slate-700/80 bg-[#0b111e] p-3.5 sm:col-span-1">
                <dt className="text-xs text-slate-400">{t('picklePayout.history.netPaidOut')}</dt>
                <dd className="mt-1 break-words text-base font-extrabold tabular-nums text-emerald-300">
                  {points(summary.netPaidOut)}
                </dd>
              </div>
              <div className="rounded-xl border border-slate-700/80 bg-[#0b111e] p-3.5">
                <dt className="text-xs text-slate-400">{t('picklePayout.history.activeCount')}</dt>
                <dd className="mt-1 text-base font-extrabold tabular-nums text-white">{summary.activeCount}</dd>
              </div>
              <div className="rounded-xl border border-slate-700/80 bg-[#0b111e] p-3.5">
                <dt className="text-xs text-slate-400">{t('picklePayout.history.undoneCount')}</dt>
                <dd className="mt-1 text-base font-extrabold tabular-nums text-amber-200">{summary.undoneCount}</dd>
              </div>
            </dl>
          ) : null}

          <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#0b111e]/80 p-3 sm:flex-row sm:items-end sm:justify-between">
            <label className="block min-w-0 flex-1 text-xs font-semibold text-slate-300 sm:max-w-xs">
              {t('picklePayout.history.playerFilter')}
              <select
                value={selectedPlayerId}
                onChange={(event) => { setSelectedPlayerId(event.target.value); setUndoBanner(null) }}
                className="mt-1 block min-h-11 w-full rounded-lg border border-slate-700 bg-[#070a12] px-3 py-2 text-sm font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <option value="">{t('picklePayout.history.allPlayers')}</option>
                {sortedPlayers.map((player) => (
                  <option key={player.id} value={player.id}>
                    {player.name}{player.status === 'inactive' ? ` (${t('rankings.inactive')})` : ''}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('picklePayout.history.statusFilter')}>
              {(['all', 'active', 'undone'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  aria-pressed={statusFilter === status}
                  onClick={() => { setStatusFilter(status); setUndoBanner(null) }}
                  className={`min-h-11 rounded-lg px-3.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                    statusFilter === status
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-700 bg-[#070a12] text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {t(`picklePayout.history.status.${status}`)}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      <p
        role="status"
        className={undoBanner ? 'mb-3 rounded-lg border border-emerald-400/35 bg-emerald-950/45 px-3 py-2 text-sm font-medium text-emerald-200' : 'sr-only'}
      >
        {undoBanner}
      </p>

      {history.isLoading ? (
        <p role="status" className="text-sm text-slate-400">{t('common.loading')}</p>
      ) : history.isError ? (
        <p role="alert" className="text-sm text-rose-400">
          {t('picklePayout.history.loadError')}{' '}
          <button type="button" onClick={() => void history.refetch()} className="min-h-11 font-bold underline">
            {t('me.retry')}
          </button>
        </p>
      ) : !items.length ? (
        <p className="text-sm text-slate-400">{t('picklePayout.history.empty')}</p>
      ) : (
        <>
          <ul className="space-y-2.5">
            {items.map((item) => (
              <PayoutHistoryItemCard
                key={item.id}
                item={item}
                adminId={adminId}
                showPlayerName={mode === 'league'}
                onUndone={handleUndone}
              />
            ))}
          </ul>
          {history.hasNextPage ? (
            <div className="mt-3">
              <button
                type="button"
                disabled={history.isFetchingNextPage}
                onClick={() => void history.fetchNextPage()}
                className="min-h-11 w-full rounded-lg border border-slate-700 bg-[#0b111e] px-4 text-sm font-bold text-emerald-300 transition-colors hover:bg-slate-800 disabled:opacity-50 sm:w-auto"
              >
                {t(history.isFetchingNextPage ? 'common.loading' : 'picklePayout.history.loadMore')}
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  )
}
