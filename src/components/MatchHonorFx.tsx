import { RankedStreak } from './RankedStreak'
import { type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useLeague } from '../context/LeagueContext'
import { usesRanked } from '../lib/ranked'
import {
  getExclusiveHonorTheme,
  type PlayerHonorEntry,
} from '../lib/rankingHonors'
import type { SideHonorSummary } from '../hooks/useMatchPlayerMeta'
import type { PlayerRankingRow } from '../types'
import { PlayerAvatar } from './PlayerAvatar'
import { RankedBadge } from './RankCrest'
import { ExecutionerBackdrop } from './ExecutionerBackdrop'
import { HonorAnimation } from './HonorAnimation'

function podiumHex(mode: 0 | 1 | 2 | 3): string | null {
  if (mode === 1) return '#eab76a'
  if (mode === 2) return '#d86e58'
  if (mode === 3) return '#7ca5c4'
  return null
}

function sideTopTrimHex(side: SideHonorSummary): string | null {
  if (!side.hasHonor) return null
  if (side.giantSlayerStage > 0 && side.podiumMode === 0) return '#dc2626'
  if (side.frostbiteStage > 0 && side.podiumMode === 0) return '#38bdf8'
  if (side.executionerStage > 0 && side.podiumMode === 0 && side.portraits.length === 0) return '#a855f7'
  return podiumHex(side.topPodiumMode) ?? podiumHex(side.podiumMode) ?? (side.primaryEntry?.betting ? '#52d89d' : '#ea762a')
}

function sideBottomTrimHex(side: SideHonorSummary): string | null {
  if (!side.hasHonor) return null
  if (side.giantSlayerStage > 0 && side.podiumMode === 0) return '#dc2626'
  if (side.frostbiteStage > 0 && side.podiumMode === 0) return '#38bdf8'
  if (side.executionerStage > 0 && side.podiumMode === 0 && side.portraits.length === 0) return '#a855f7'
  if (side.hasSplit) return podiumHex(side.bottomPodiumMode) ?? podiumHex(side.podiumMode) ?? '#ea762a'
  return podiumHex(side.podiumMode) ?? (side.primaryEntry?.betting ? '#52d89d' : '#ea762a')
}

export function MatchSideBackdrop({
  honor,
  side,
  compact = false,
}: {
  honor: SideHonorSummary
  side: 'home' | 'away'
  compact?: boolean
}) {
  if (!honor.hasHonor) return null

  const variant = compact ? 'row' : side
  const [first, second] = honor.portraits
  // Mirror the teammate podium split cleanly across the center VS arena on wide screens.
  const [start, end] = side === 'home' && !compact ? [42, 58] : [58, 42]
  return (
    <div
      aria-hidden="true"
      className={compact ? 'pointer-events-none absolute inset-0 z-0 sm:hidden' : 'relative overflow-hidden'}
      style={compact ? undefined : {
        maskImage:
          side === 'home'
            ? 'linear-gradient(90deg, transparent 2%, rgba(0,0,0,0.45) 28%, black 62%, rgba(0,0,0,0.88) 92%, transparent 100%)'
            : 'linear-gradient(270deg, transparent 2%, rgba(0,0,0,0.45) 28%, black 62%, rgba(0,0,0,0.88) 92%, transparent 100%)',
      }}
    >
      {second ? (
        <>
          <HonorAnimation
            portrait={first}
            variant={variant}
            portraitFocus={0.29}
            clipPath={`polygon(0 0, 100% 0, 100% ${end}%, 0 ${start}%)`}
          />
          <HonorAnimation
            portrait={second}
            variant={variant}
            portraitFocus={0.71}
            clipPath={`polygon(0 ${start}%, 100% ${end}%, 100% 100%, 0 100%)`}
          />
        </>
      ) : first ? (
        <HonorAnimation portrait={first} variant={variant} />
      ) : honor.executionerStage !== 0 ? (
        <ExecutionerBackdrop stage={honor.executionerStage} variant={variant} />
      ) : null}
      {second && (
        <div
          data-honor-divider={compact ? undefined : side}
          className="absolute inset-0"
          style={{
            clipPath: `polygon(0 ${start - 0.9}%, 100% ${end - 0.9}%, 100% ${end + 0.9}%, 0 ${start + 0.9}%)`,
            background: 'linear-gradient(90deg, transparent 6%, #cbd5e1 48%, #94a3b8 72%, transparent 96%)',
          }}
        />
      )}
      {compact && (
        <div className="absolute inset-0 bg-[linear-gradient(90deg,#080c15f5_0%,#080c15d6_40%,#080c1552_55%,transparent_72%)]" />
      )}
      <HonorAnimation
        fire={honor.fireStage || null}
        overPortrait={honor.portraits.length > 0 || honor.executionerStage > 0}
        variant={variant}
      />
    </div>
  )
}

export function MatchHonorBackdrop({ left, right }: { left: SideHonorSummary; right: SideHonorSummary }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden sm:block">
      <div className="grid h-full w-full grid-cols-2">
        {left.hasHonor ? <MatchSideBackdrop honor={left} side="home" /> : <div />}
        {right.hasHonor ? <MatchSideBackdrop honor={right} side="away" /> : <div />}
      </div>
      {/* Soft outer-flank readability scrim so player names & 3D crests stay razor crisp while center portraits pop */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(7,10,18,0.86) 0%, rgba(7,10,18,0.46) 24%, rgba(7,10,18,0.06) 44%, rgba(7,10,18,0.06) 56%, rgba(7,10,18,0.46) 76%, rgba(7,10,18,0.86) 100%)',
        }}
      />
    </div>
  )
}

export function MatchCardTrim({
  left,
  right,
}: {
  left: SideHonorSummary
  right: SideHonorSummary
}) {
  const lTop = sideTopTrimHex(left)
  const rTop = sideTopTrimHex(right)
  if (!lTop && !rTop) return null

  const lBot = sideBottomTrimHex(left) ?? lTop
  const rBot = sideBottomTrimHex(right) ?? rTop
  const topStart = lTop ?? '#334155'
  const topEnd = rTop ?? '#334155'
  const botStart = lBot ?? '#334155'
  const botEnd = rBot ?? '#334155'
  const center = left.podiumMode === 1 || right.podiumMode === 1 ? '#f5f0ff' : '#f5e6c4'
  const thick = left.podiumMode === 1 || right.podiumMode === 1

  return (
    <>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 z-20 ${thick ? 'h-[2px]' : 'h-px'}`}
        style={{
          background: `linear-gradient(90deg, ${topStart}55, ${topStart}ee 24%, ${center}cc 50%, ${topEnd}ee 76%, ${topEnd}55)`,
        }}
      />
      <span
        aria-hidden="true"
        className={`honor-edge-gleam pointer-events-none absolute top-0 left-0 z-20 ${thick ? 'h-[2px] w-1/3' : 'h-px w-1/4'}`}
        style={{
          background: `linear-gradient(90deg, transparent, #ffffff, ${center}, transparent)`,
        }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-px"
        style={{
          background: `linear-gradient(90deg, ${botStart}44, ${botStart}cc 28%, ${botEnd}cc 72%, ${botEnd}44)`,
        }}
      />
    </>
  )
}

function PlayerHonorMiniTags({
  entry,
  executionerStage,
  showBetting,
  showStreak,
}: {
  entry?: PlayerHonorEntry
  executionerStage?: number
  showBetting: boolean
  showStreak: boolean
}) {
  return (
    <>
      {entry?.podium?.kind === 'top1' ? (
        <span className="font-serif-crest inline-flex items-center rounded border border-amber-300/80 bg-[#140a24]/90 px-1 py-px text-[9px] font-bold tracking-wider text-white uppercase">
          {entry.podium.count > 1 ? `#1·${entry.podium.count}×` : '#1'}
        </span>
      ) : entry?.podium?.kind === 'top2' ? (
        <span className="font-serif-crest inline-flex items-center rounded border border-[#d86e58]/75 bg-[#0d0d14]/90 px-1 py-px text-[9px] font-bold tracking-wider text-[#ffc6b6] uppercase">
          #2
        </span>
      ) : entry?.podium?.kind === 'top3' ? (
        <span className="font-serif-crest inline-flex items-center rounded border border-[#84aecc]/55 bg-[#0c111a]/85 px-1 py-px text-[9px] font-bold tracking-wider text-[#bdd4e6] uppercase">
          #3
        </span>
      ) : null}
      {entry?.giantSlayer ? (
        <span
          data-honor-kind="giant-slayer"
          className="font-serif-crest inline-flex items-center gap-0.5 rounded border border-red-500/80 bg-[#140a0c]/92 px-1 py-px text-[9px] font-bold tracking-wider text-red-100 uppercase"
        >
          <svg
            className="h-2.5 w-2.5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 21L17 4" />
            <path d="M17 4C11.5 3 6.2 5.2 3.5 9.8C8.4 7.6 12.8 7.8 15.8 9.2" />
          </svg>
          {entry.giantSlayer.kills}
        </span>
      ) : null}
      {entry?.frostbite ? (
        <span
          data-honor-kind="frostbite"
          className="font-serif-crest inline-flex items-center gap-0.5 rounded border border-sky-400/80 bg-[#071828]/92 px-1 py-px text-[9px] font-bold tracking-wider text-sky-100 uppercase"
        >
          <svg
            className="h-2.5 w-2.5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 2v20M4.93 7l14.14 10M19.07 7L4.93 17" />
          </svg>
          {entry.frostbite.shutdowns}
        </span>
      ) : null}
      {executionerStage ? (
        <span
          data-honor-kind="executioner"
          className="font-serif-crest inline-flex items-center rounded border border-violet-400/80 bg-[#180a2e]/92 px-1 py-px text-[9px] font-bold tracking-wider text-violet-100 uppercase"
        >
          {['I', 'II', 'III', 'IV', 'V'][executionerStage - 1]}
        </span>
      ) : null}
      {showBetting && entry?.betting ? (
        <span data-honor-kind="betting" className="font-serif-crest inline-flex rounded border border-emerald-400/70 bg-[#071711]/90 px-1 py-px text-[9px] font-bold text-emerald-100">
          ✦ {entry.betting.count}×
        </span>
      ) : null}
      {showStreak && entry?.streak ? (
        <span className="font-serif-crest inline-flex items-center rounded border border-orange-400/80 bg-[#140808]/90 px-1 py-px text-[9px] font-bold tracking-wider text-orange-100 uppercase">
          {entry.streak.count}W
        </span>
      ) : null}
    </>
  )
}

export function MatchPlayerRow({
  name,
  poolPlayerId,
  ranking,
  honor,
  executionerStage,
  alignEnd = false,
  showBetting = false,
}: {
  name: string
  poolPlayerId?: string
  ranking?: PlayerRankingRow
  honor?: PlayerHonorEntry
  executionerStage?: number
  alignEnd?: boolean
  showBetting?: boolean
}) {
  const { league, leaguePath } = useLeague()
  const isRankedLeague = usesRanked(league.id)
  const theme = honor ? getExclusiveHonorTheme(honor) : null

  const avatarRing =
    honor?.podium?.kind === 'top1'
      ? 'ring-1 ring-amber-300/85'
      : honor?.podium?.kind === 'top2'
        ? 'ring-1 ring-[#d86e58]/80'
        : honor?.podium?.kind === 'top3'
          ? 'ring-1 ring-[#84aecc]/65'
          : honor?.giantSlayer
            ? honor.giantSlayer.stage >= 4
              ? 'ring-1 ring-red-400/90'
              : 'ring-1 ring-slate-300/75'
            : honor?.frostbite
              ? honor.frostbite.stage >= 4
                ? 'ring-1 ring-sky-200/95'
                : 'ring-1 ring-sky-400/85'
              : executionerStage
                ? 'ring-1 ring-violet-400/90'
                : honor?.streak
                  ? 'ring-1 ring-orange-400/80'
                  : ''

  const crestNode = (() => {
    if (ranking?.ranked) {
      if (!ranking.provisional && ranking.rank !== null) {
        return (
          <span
            className={`inline-flex shrink-0 items-center justify-center ${theme?.crestClass ?? ''}`}
            style={theme?.crestStyle as CSSProperties | undefined}
          >
            <RankedBadge className="w-5.5 drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] sm:w-7" score={ranking.ranked.rp} />
          </span>
        )
      }
      return (
        <span
          aria-hidden="true"
          className="grid size-5 shrink-0 place-items-center rounded-full border border-dashed border-slate-500/80 bg-slate-900/90 text-[10px] font-bold text-slate-400 sm:size-6"
        >
          ?
        </span>
      )
    }

    if (!isRankedLeague && ranking && ranking.rank !== null) {
      const rankPillClass =
        ranking.rank === 1
          ? 'border-amber-300/75 bg-amber-950/90 text-amber-100'
          : ranking.rank === 2
            ? 'border-[#d86e58]/70 bg-[#1a150b]/90 text-[#ffc6b6]'
            : ranking.rank === 3
              ? 'border-[#84aecc]/55 bg-slate-900/90 text-[#bdd4e6]'
              : 'border-slate-700 bg-slate-900/85 text-slate-300'
      return (
        <span
          aria-hidden="true"
          className={`font-serif-crest grid size-5 shrink-0 place-items-center rounded-full border text-[10px] font-bold sm:size-6 ${rankPillClass}`}
        >
          {ranking.rank}
        </span>
      )
    }

    return null
  })()

  const layout = `flex min-h-7 min-w-0 items-center gap-1.5 rounded-md ${alignEnd ? 'sm:flex-row-reverse sm:text-right' : ''}`
  const content = (
    <>
      <span className={`inline-flex shrink-0 items-center gap-1.5 ${alignEnd ? 'sm:flex-row-reverse' : ''}`}>
        {crestNode}
        <PlayerAvatar
          name={name}
          avatarUrl={ranking?.avatarUrl}
          size="xs"
          tone="dark"
          className={avatarRing}
        />
      </span>
      <span className={`flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 ${alignEnd ? 'sm:justify-end' : ''}`}>
        <span className="flex min-w-0 items-center gap-1.5">
          <span data-match-player-name className="min-w-0 text-[13px] leading-snug font-bold text-slate-100 [overflow-wrap:anywhere] drop-shadow-[0_1px_5px_rgba(0,0,0,.98)] sm:truncate">
            {name}
          </span>
          <RankedStreak ranked={ranking?.ranked} />
        </span>
        {honor || executionerStage ? (
          <PlayerHonorMiniTags
            entry={honor}
            executionerStage={executionerStage}
            showBetting={showBetting}
            showStreak={!isRankedLeague && !ranking?.ranked}
          />
        ) : null}
      </span>
    </>
  )

  return poolPlayerId ? (
    <Link
      to={leaguePath(`/players/${poolPlayerId}`)}
      onClick={(event) => event.stopPropagation()}
      className={`${layout} underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300`}
    >
      {content}
    </Link>
  ) : <div className={layout}>{content}</div>
}
