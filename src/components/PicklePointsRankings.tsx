import { useQuery } from '@tanstack/react-query'
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useBettingHonor, usePickleLeaderboard } from '../hooks/usePicklePoints'
import { usePlayerPool } from '../hooks/usePlayerPool'
import { fetchPickleContributions } from '../lib/picklePointsApi'
import { formatPicklePoints, type PickleRankingRow } from '../lib/picklePoints'
import {
  bettingStageForCount,
  getExclusiveHonorTheme,
  type BettingHonor,
  type PlayerHonorEntry,
} from '../lib/rankingHonors'
import {
  BettingKingEmblem,
  ExclusiveHairlineFrame,
  ExclusiveHonorTags,
  ExclusiveShaderBackdrop,
} from './ExclusiveHonorFx'
import { ErrorState } from './Layout'
import { PlayerAvatar } from './PlayerAvatar'
import { useLeague } from '../context/LeagueContext'
import { useAuth } from '../context/AuthContext'
import { PicklePayoutForm } from './PicklePayoutForm'
import { PicklePayoutHistory } from './PicklePayoutHistory'

function PlayerContributions({ playerId }: { playerId: string }) {
  const { t } = useTranslation()
  const { league } = useLeague()
  const history = useQuery({ queryKey: ['pickle-points', 'contributions', league.id, playerId], queryFn: () => fetchPickleContributions(league.id, playerId), refetchOnWindowFocus: 'always' })
  if (history.isLoading) return <p className="p-3 text-sm text-slate-300">{t('common.loading')}</p>
  if (history.error) return <ErrorState message={history.error.message} />
  return <ul className="mt-2 space-y-2 border-t border-slate-800/90 pt-3 text-xs text-slate-300">
    {!history.data?.length ? <li>{t('pickle.noContributions')}</li> : history.data.map((item) => <li key={item.season_id} className="flex flex-wrap justify-between gap-2">
      <span>{item.league_name} · {item.season_name} · {item.team_name}</span><span className="font-semibold text-emerald-300">{formatPicklePoints(item.amount)}</span>
    </li>)}
  </ul>
}

function BettingKingPickleRow({
  player,
  avatarUrl,
  betting,
  expanded,
  onToggle,
  details,
}: {
  player: PickleRankingRow
  avatarUrl?: string | null
  betting: BettingHonor
  expanded: boolean
  onToggle: () => void
  details: ReactNode
}) {
  const { t } = useTranslation()
  const rowRef = useRef<HTMLLIElement>(null)
  const entry: PlayerHonorEntry = { podium: null, streak: null, betting }
  const theme = getExclusiveHonorTheme(entry)
  const s = betting.stage
  const avatarRing =
    s >= 5
      ? 'ring-2 ring-yellow-100 shadow-[0_0_18px_rgba(253,224,71,0.75)]'
      : s >= 4
        ? 'ring-2 ring-yellow-300 shadow-[0_0_16px_rgba(52,211,153,0.75)]'
        : s >= 3
          ? 'ring-2 ring-yellow-400/85 shadow-[0_0_14px_rgba(16,185,129,0.65)]'
          : 'ring-1 ring-emerald-300/80 shadow-[0_0_10px_rgba(16,185,129,0.45)]'

  return (
    <li data-scroll-row={player.id} data-members={player.id}
      ref={rowRef}
      data-betting-honor={betting.stage}
      className={`relative isolate overflow-hidden border-b border-black/80 bg-[#070c0d] px-4 last:border-0 ${theme.padYClass}`}
      style={
        {
          backgroundColor: '#070c0d',
          backgroundImage: theme.fallbackBg,
          '--gleam-dur': theme.gleamDur,
        } as CSSProperties
      }
    >
      <ExclusiveShaderBackdrop entry={entry} />
      <ExclusiveHairlineFrame theme={theme} />

      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={`pickle-history-${player.id}`}
        onClick={onToggle}
        className="relative z-20 flex min-h-11 w-full items-center gap-2.5 rounded-lg text-left transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 sm:gap-3"
      >
        <span
          className={`font-serif-crest min-w-7 shrink-0 drop-shadow-[0_1px_5px_rgba(0,0,0,0.96)] ${theme.rankTextClass}`}
          style={{ color: theme.rankTint }}
        >
          #{player.rank}
        </span>
        <span
          className={`inline-flex shrink-0 items-center justify-center ${theme.crestClass}`}
          style={theme.crestStyle}
        >
          <BettingKingEmblem stage={betting.stage} className="h-8 w-8 sm:h-9 sm:w-9" />
        </span>
        <PlayerAvatar
          name={player.name}
          avatarUrl={avatarUrl}
          size="sm"
          tone="dark"
          className={avatarRing}
        />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className={`break-words drop-shadow-[0_1px_5px_rgba(0,0,0,0.98)] ${theme.nameTextClass}`}>
              {player.name}
            </span>
            <ExclusiveHonorTags entry={entry} />
            {player.status === 'inactive' ? (
              <span className="text-xs font-normal text-slate-300">{t('rankings.inactive')}</span>
            ) : null}
          </span>
          <span className="mt-0.5 block text-xs font-medium text-emerald-200/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.96)]">
            {betting.latestSeasonName
              ? t('pickle.betKingProfit', {
                  profit: formatPicklePoints(betting.latestNetProfit),
                  season: betting.latestSeasonName,
                })
              : t('pickle.viewContributions')}
          </span>
        </span>
        <span
          className="shrink-0 text-sm font-extrabold tabular-nums drop-shadow-[0_1px_5px_rgba(0,0,0,0.98)] sm:text-base"
          style={{ color: theme.deltaTint }}
        >
          {formatPicklePoints(player.balance)}
        </span>
      </button>

      <div id={`pickle-history-${player.id}`} hidden={!expanded} className="relative z-20">
        {details}
      </div>
    </li>
  )
}

export function PicklePointsRankings() {
  const { t } = useTranslation()
  const { isAdmin, user } = useAuth()
  const { league } = useLeague()
  const rankings = usePickleLeaderboard()
  const bettingHonorQuery = useBettingHonor()
  const pool = usePlayerPool()
  const avatarById = new Map((pool.data ?? []).map((p) => [p.id, p.avatar_url ?? null]))
  const [expanded, setExpanded] = useState<string | null>(null)
  const [payoutPlayer, setPayoutPlayer] = useState<string | null>(null)
  const [adminView, setAdminView] = useState<'leaderboard' | 'payouts'>('leaderboard')
  const activeView = isAdmin && user ? adminView : 'leaderboard'

  const bettingRecord = bettingHonorQuery.data ?? null
  const bettingStage = bettingRecord ? bettingStageForCount(bettingRecord.consecutiveCount) : null
  const bettingHonor: BettingHonor | null =
    bettingRecord && bettingStage
      ? {
          count: bettingRecord.consecutiveCount,
          stage: bettingStage,
          latestNetProfit: bettingRecord.latestNetProfit,
          latestSeasonName: bettingRecord.latestSeasonName,
        }
      : null

  if (rankings.isLoading) return <p className="text-sm text-slate-300">{t('common.loading')}</p>
  if (rankings.error) return <ErrorState message={rankings.error.message} />
  return <div>
    {isAdmin && user ? (
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={t('picklePayout.history.adminViews')}>
        {(['leaderboard', 'payouts'] as const).map((view) => (
          <button
            key={view}
            type="button"
            aria-pressed={activeView === view}
            onClick={() => setAdminView(view)}
            className={`min-h-11 rounded-lg px-4 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
              activeView === view
                ? 'bg-emerald-600 text-white shadow-[0_2px_10px_rgba(16,185,129,0.28)]'
                : 'border border-slate-700/80 bg-[#0b111e] text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            {t(view === 'leaderboard' ? 'picklePayout.history.leaderboardTab' : 'picklePayout.history.title')}
          </button>
        ))}
      </div>
    ) : null}

    {activeView === 'payouts' && user ? (
      <PicklePayoutHistory
        key={`${league.id}:${user.id}`}
        mode="league"
        adminId={user.id}
        players={rankings.data ?? []}
      />
    ) : (
      <>
        <p className="mb-4 rounded-xl border border-emerald-400/25 bg-emerald-950/40 px-3.5 py-2.5 text-sm text-emerald-100">{t('pickle.leagueHelp')}</p>
        {!rankings.data?.length ? <p className="text-sm text-slate-400">{t('rankings.empty')}</p> : <ol className="overflow-hidden rounded-xl border border-slate-700/75 bg-[#0b111e] text-slate-100 shadow-lg">
          {rankings.data.map((player) => {
            const isExpanded = expanded === player.id
            const details = (
              <>
                {isExpanded ? <PlayerContributions playerId={player.id} /> : null}
                {isAdmin && user && (isExpanded || payoutPlayer === player.id) ? <>
                  <button type="button" aria-expanded={payoutPlayer === player.id} aria-controls={`pickle-payout-${player.id}`}
                    onClick={() => setPayoutPlayer((prev) => prev === player.id ? null : player.id)}
                    className="mt-2 min-h-11 rounded-lg border border-emerald-400/40 bg-emerald-950/50 px-3 text-sm font-bold text-emerald-200 hover:bg-emerald-900/50">
                    {t('picklePayout.title')}
                  </button>
                  <div id={`pickle-payout-${player.id}`} hidden={payoutPlayer !== player.id} className="mt-2 rounded-xl border border-slate-800 bg-[#070a12]/80 p-3">
                    {payoutPlayer === player.id ? (
                      <>
                        <PicklePayoutForm key={`${league.id}:${user.id}:${player.id}`} player={player} adminId={user.id} />
                        <PicklePayoutHistory key={`player:${league.id}:${user.id}:${player.id}`} mode="player" adminId={user.id} playerId={player.id} />
                      </>
                    ) : null}
                  </div>
                </> : null}
              </>
            )

            if (bettingRecord && bettingHonor && player.id === bettingRecord.playerId && player.status === 'active') {
              return (
                <BettingKingPickleRow
                  key={player.id}
                  player={player}
                  avatarUrl={avatarById.get(player.id)}
                  betting={bettingHonor}
                  expanded={isExpanded}
                  onToggle={() => setExpanded((prev) => (prev === player.id ? null : player.id))}
                  details={details}
                />
              )
            }

            return <li data-scroll-row={player.id} data-members={player.id} key={player.id} className="border-b border-slate-800/80 p-4 last:border-0">
              <button type="button" aria-expanded={isExpanded} aria-controls={`pickle-history-${player.id}`} onClick={() => setExpanded((prev) => prev === player.id ? null : player.id)} className="flex min-h-11 w-full items-center gap-3 rounded-lg text-left transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400">
                <span className="min-w-8 text-sm font-bold text-emerald-400">#{player.rank}</span>
                <PlayerAvatar name={player.name} avatarUrl={avatarById.get(player.id)} size="sm" tone="dark" />
                <span className="min-w-0 flex-1 break-words text-sm font-semibold text-slate-100">{player.name}{player.status === 'inactive' ? <span className="ml-2 text-xs font-normal text-slate-400">{t('rankings.inactive')}</span> : null}<span className="block text-xs font-normal text-slate-400">{t('pickle.viewContributions')}</span></span>
                <span className="shrink-0 text-sm font-bold tabular-nums text-emerald-300 sm:text-base">{formatPicklePoints(player.balance)}</span>
              </button>
              <div id={`pickle-history-${player.id}`} hidden={!isExpanded}>
                {details}
              </div>
            </li>
          })}
        </ol>}
        <p className="mt-3 text-xs text-slate-400">{t('pickle.displayHelp')}</p>
      </>
    )}
  </div>
}
