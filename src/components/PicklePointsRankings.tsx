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
import { useLeagueHolidayTheme } from '../features/holiday-theme/LeagueHolidayThemeContext'
import { PicklePayoutForm } from './PicklePayoutForm'
import { PicklePayoutHistory } from './PicklePayoutHistory'
import { Button, EmptyPanel, LoadingPanel, SegmentedControl } from './ui'

function PlayerContributions({ playerId }: { playerId: string }) {
  const { t } = useTranslation()
  const { league } = useLeague()
  const history = useQuery({ queryKey: ['pickle-points', 'contributions', league.id, playerId], queryFn: () => fetchPickleContributions(league.id, playerId), refetchOnWindowFocus: 'always' })
  if (history.isLoading) return <p className="p-3 text-sm text-[#B6C2D4]">{t('common.loading')}</p>
  if (history.error) return <ErrorState message={history.error.message} />
  return (
    <ul className="mt-3 space-y-2 border-t border-[#2B3D58] pt-3 text-xs text-[#B6C2D4]">
      {!history.data?.length ? <li>{t('pickle.noContributions')}</li> : history.data.map((item) => (
        <li key={item.season_id} className="flex flex-wrap justify-between gap-2">
          <span>{item.league_name} · {item.season_name} · {item.team_name}</span>
          <span className="font-bold text-[#34D399] tabular-nums">{formatPicklePoints(item.amount)}</span>
        </li>
      ))}
    </ul>
  )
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
  const { quietHonors } = useLeagueHolidayTheme()
  const rowRef = useRef<HTMLLIElement>(null)
  const entry: PlayerHonorEntry = { podium: null, streak: null, betting }
  const theme = getExclusiveHonorTheme(entry)
  const s = betting.stage
  const avatarRing = quietHonors
    ? ''
    : s >= 5
      ? 'ring-2 ring-yellow-100 shadow-[0_0_18px_rgba(253,224,71,0.75)]'
      : s >= 4
        ? 'ring-2 ring-yellow-300 shadow-[0_0_16px_rgba(52,211,153,0.75)]'
        : s >= 3
          ? 'ring-2 ring-yellow-400/85 shadow-[0_0_14px_rgba(16,185,129,0.65)]'
          : 'ring-1 ring-emerald-300/80 shadow-[0_0_10px_rgba(16,185,129,0.45)]'

  return (
    <li
      data-scroll-row={player.id}
      data-members={player.id}
      ref={rowRef}
      data-betting-honor={betting.stage}
      className={
        quietHonors
          ? 'relative isolate overflow-hidden border-b border-ds-border-subtle bg-ds-surface px-4 py-3 last:border-0'
          : `relative isolate overflow-hidden border-b border-black/80 bg-[#070c0d] px-4 last:border-0 ${theme.padYClass}`
      }
      style={
        quietHonors
          ? undefined
          : ({
              backgroundColor: '#070c0d',
              backgroundImage: theme.fallbackBg,
              '--gleam-dur': theme.gleamDur,
            } as CSSProperties)
      }
    >
      <ExclusiveShaderBackdrop entry={entry} />
      <ExclusiveHairlineFrame theme={theme} />

      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={`pickle-history-${player.id}`}
        onClick={onToggle}
        className="ds-interactive relative z-20 flex min-h-12 w-full items-center gap-2.5 rounded-xl text-left hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] sm:gap-3"
      >
        <span
          className={
            quietHonors
              ? 'min-w-7 shrink-0 text-sm font-bold text-ds-muted tabular-nums'
              : `font-serif-crest min-w-7 shrink-0 drop-shadow-[0_1px_5px_rgba(0,0,0,0.96)] ${theme.rankTextClass}`
          }
          style={quietHonors ? undefined : { color: theme.rankTint }}
        >
          #{player.rank}
        </span>
        {!quietHonors ? (
          <span
            className={`inline-flex shrink-0 items-center justify-center ${theme.crestClass}`}
            style={theme.crestStyle}
          >
            <BettingKingEmblem stage={betting.stage} className="h-8 w-8 sm:h-9 sm:w-9" />
          </span>
        ) : null}
        <PlayerAvatar
          name={player.name}
          avatarUrl={avatarUrl}
          size="sm"
          tone="dark"
          className={avatarRing}
        />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span
              className={
                quietHonors
                  ? 'break-words font-bold text-ds-text'
                  : `break-words drop-shadow-[0_1px_5px_rgba(0,0,0,0.98)] ${theme.nameTextClass}`
              }
            >
              {player.name}
            </span>
            <ExclusiveHonorTags entry={entry} />
            {player.status === 'inactive' ? (
              <span className="text-xs font-normal text-[#B6C2D4]">{t('rankings.inactive')}</span>
            ) : null}
          </span>
          <span
            className={`mt-0.5 block text-xs font-medium ${
              quietHonors ? 'text-ds-muted' : 'text-emerald-200/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.96)]'
            }`}
          >
            {betting.latestSeasonName
              ? t('pickle.betKingProfit', {
                  profit: formatPicklePoints(betting.latestNetProfit),
                  season: betting.latestSeasonName,
                })
              : t('pickle.viewContributions')}
          </span>
        </span>
        <span
          className={`shrink-0 text-sm font-extrabold tabular-nums sm:text-base ${
            quietHonors ? 'text-ds-accent-soft' : 'drop-shadow-[0_1px_5px_rgba(0,0,0,0.98)]'
          }`}
          style={quietHonors ? undefined : { color: theme.deltaTint }}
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

  if (rankings.isLoading) return <LoadingPanel label={t('common.loading')} />
  if (rankings.error) return <ErrorState message={rankings.error.message} />
  return (
    <div className="space-y-4">
      {isAdmin && user ? (
        <SegmentedControl<'leaderboard' | 'payouts'>
          ariaLabel={t('picklePayout.history.adminViews')}
          value={activeView}
          onValueChange={setAdminView}
          fullWidth={false}
          className="w-full sm:w-auto sm:min-w-80"
          options={[
            { value: 'leaderboard', label: t('picklePayout.history.leaderboardTab') },
            { value: 'payouts', label: t('picklePayout.history.title') },
          ]}
        />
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
          {!rankings.data?.length ? (
            <EmptyPanel title={t('rankings.empty')} />
          ) : (
            <ol className="divide-y divide-[#2B3D58] overflow-hidden rounded-2xl border border-[#2B3D58] bg-[#111C2E] text-[#F8FAFC] shadow-[0_10px_28px_-12px_rgba(2,6,23,0.72)]">
              {rankings.data.map((player) => {
                const isExpanded = expanded === player.id
                const details = (
                  <>
                    {isExpanded ? <PlayerContributions playerId={player.id} /> : null}
                    {isAdmin && user && (isExpanded || payoutPlayer === player.id) ? (
                      <>
                        <div className="mt-3">
                          <Button
                            variant="secondary"
                            size="md"
                            aria-expanded={payoutPlayer === player.id}
                            aria-controls={`pickle-payout-${player.id}`}
                            onClick={() => setPayoutPlayer((prev) => prev === player.id ? null : player.id)}
                          >
                            {t('picklePayout.title')}
                          </Button>
                        </div>
                        <div id={`pickle-payout-${player.id}`} hidden={payoutPlayer !== player.id} className="mt-3 rounded-xl border border-[#2B3D58] bg-[#0B1422] p-3.5">
                          {payoutPlayer === player.id ? (
                            <>
                              <PicklePayoutForm key={`${league.id}:${user.id}:${player.id}`} player={player} adminId={user.id} />
                              <PicklePayoutHistory key={`player:${league.id}:${user.id}:${player.id}`} mode="player" adminId={user.id} playerId={player.id} />
                            </>
                          ) : null}
                        </div>
                      </>
                    ) : null}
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

                return (
                  <li data-scroll-row={player.id} data-members={player.id} key={player.id} className="p-4">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={`pickle-history-${player.id}`}
                      onClick={() => setExpanded((prev) => prev === player.id ? null : player.id)}
                      className="ds-interactive group flex min-h-11 w-full items-center gap-3 rounded-xl text-left hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]"
                    >
                      <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl border border-[#64748B]/60 bg-[#19283D] text-xs font-extrabold text-[#34D399] tabular-nums">
                        #{player.rank}
                      </span>
                      <PlayerAvatar name={player.name} avatarUrl={avatarById.get(player.id)} size="sm" tone="dark" />
                      <span className="min-w-0 flex-1 break-words text-sm font-bold text-[#F8FAFC] group-hover:text-[#34D399]">
                        {player.name}
                        {player.status === 'inactive' ? <span className="ml-2 text-xs font-normal text-[#B6C2D4]">{t('rankings.inactive')}</span> : null}
                        <span className="mt-0.5 block text-xs font-medium text-[#B6C2D4]">{t('pickle.viewContributions')}</span>
                      </span>
                      <span className="shrink-0 text-base font-extrabold tabular-nums text-[#34D399]">
                        {formatPicklePoints(player.balance)}
                      </span>
                      <svg
                        aria-hidden="true"
                        className={`size-4 shrink-0 text-[#B6C2D4] transition-transform duration-150 ${isExpanded ? 'rotate-180 text-[#34D399]' : ''}`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2.25}
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
                      </svg>
                    </button>
                    <div id={`pickle-history-${player.id}`} hidden={!isExpanded}>
                      {details}
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </>
      )}
    </div>
  )
}
