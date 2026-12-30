import { useTranslation } from 'react-i18next'
import { RankedStreak } from './RankedStreak'
import { type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useLeague } from '../context/LeagueContext'
import { useLeagueHolidayTheme } from '../features/holiday-theme/LeagueHolidayThemeContext'
import { usesRanked } from '../lib/ranked'
import {
  getExclusiveHonorTheme,
  visibleBettingHonor,
  type RankingHonors,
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
  if (side.executionerStage > 0 && side.podiumMode === 0 && !side.primaryEntry?.betting) return '#a855f7'
  return podiumHex(side.topPodiumMode) ?? podiumHex(side.podiumMode) ?? (side.primaryEntry?.betting ? '#52d89d' : '#ea762a')
}

function sideBottomTrimHex(side: SideHonorSummary): string | null {
  if (!side.hasHonor) return null
  if (side.giantSlayerStage > 0 && side.podiumMode === 0) return '#dc2626'
  if (side.frostbiteStage > 0 && side.podiumMode === 0) return '#38bdf8'
  if (side.executionerStage > 0 && side.podiumMode === 0 && !side.primaryEntry?.betting) return '#a855f7'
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
  const { quietHonors } = useLeagueHolidayTheme()
  if (quietHonors || !honor.hasHonor) return null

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
      {compact && second ? (
        <>
          <div className="absolute inset-0" style={{ clipPath: 'polygon(0 0, 84% 0, 69% 100%, 0 100%)' }}>
            <div className="absolute inset-0 -translate-x-[10%]">
              <HonorAnimation portrait={first} variant="row" />
            </div>
          </div>
          <div className="absolute inset-0" style={{ clipPath: 'polygon(84% 0, 100% 0, 100% 100%, 69% 100%)' }}>
            <div className="absolute inset-0 translate-x-[12%]">
              <HonorAnimation portrait={second} variant="row" />
            </div>
          </div>
          <div className="absolute inset-0 bg-violet-100/90" style={{ clipPath: 'polygon(83.7% 0,84.4% 0,69.3% 100%,68.6% 100%)' }} />
        </>
      ) : second ? (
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
      {!compact && second && (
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
        <div className="absolute inset-0 bg-[linear-gradient(90deg,#080c15f5_0%,#080c15ed_39%,#080c1580_55%,transparent_68%)]" />
      )}
      <HonorAnimation
        fire={honor.fireStage || null}
        overPortrait={honor.portraits.length > 0 || honor.executionerStage > 0}
        variant={variant}
      />
    </div>
  )
}

export function MatchHonorBackdrop({ left, right, inline = false }: { left: SideHonorSummary; right: SideHonorSummary; inline?: boolean }) {
  const { quietHonors } = useLeagueHolidayTheme()
  if (quietHonors) return null

  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${inline ? '-z-10' : 'hidden sm:block'}`}>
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
  const { quietHonors } = useLeagueHolidayTheme()
  if (quietHonors) return null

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

const honorStyles = {
  top1: ['♛', 'text-amber-300'],
  top2: ['⚔', 'text-orange-300'],
  top3: ['♞', 'text-slate-300'],
  giantSlayer: ['☠', 'text-red-300'],
  frostbite: ['❄', 'text-sky-300'],
  executioner: ['🪓', 'text-violet-300'],
  betting: ['✦', 'text-emerald-300'],
  streak: ['🔥', 'text-orange-300'],
} as const

function PlayerHonors({ entry, executioner, compact }: {
  compact?: boolean
  entry?: PlayerHonorEntry
  executioner?: RankingHonors['executioner']
}) {
  const { t } = useTranslation()
  const { quietHonors } = useLeagueHolidayTheme()
  const betting = visibleBettingHonor(entry)

  function caption(kind: keyof typeof honorStyles, stage = 1, count?: number) {
    const [icon, color] = honorStyles[kind]
    const level = stage > 1 ? ' ' + ['I', 'II', 'III', 'IV', 'V'][stage - 1] : ''
    if (quietHonors) {
      const detail = !compact ? t(`matchHonors.${kind}.detail`, { count, season: betting?.latestSeasonName }) : null
      return (
        <span data-honor-kind={kind} data-honor-subtle="true" className="block w-full text-xs leading-snug font-normal text-ds-muted [overflow-wrap:anywhere]">
          <span className="font-medium text-ds-muted">
            {t(`matchHonors.${kind}.title`)}{level}
          </span>
          {detail ? ` · ${detail}` : null}
        </span>
      )
    }
    return (
      <span data-honor-kind={kind} className="block w-full text-xs leading-4 text-slate-200 [overflow-wrap:anywhere] [text-shadow:0_1px_4px_black,0_0_6px_black]">
        <span className={`block text-[11px] font-extrabold tracking-wide uppercase ${color}`}>
          <span aria-hidden="true">{icon} </span>
          {t(`matchHonors.${kind}.title`)}{level}
        </span>
        {!compact && t(`matchHonors.${kind}.detail`, { count, season: betting?.latestSeasonName })}
      </span>
    )
  }

  return (
    <>
      {entry?.podium && caption(entry.podium.kind, entry.podium.stage)}
      {entry?.giantSlayer && caption('giantSlayer', entry.giantSlayer.stage, entry.giantSlayer.kills)}
      {entry?.frostbite && caption('frostbite', entry.frostbite.stage, entry.frostbite.shutdowns)}
      {executioner && caption('executioner', executioner.stage, executioner.count)}
      {betting && caption('betting', betting.stage)}
      {entry?.streak && caption('streak', entry.streak.stage, entry.streak.count)}
    </>
  )
}

export function MatchPlayerRow({
  name,
  poolPlayerId,
  ranking,
  honor,
  executioner,
  compact = false,
  alignEnd = false,
  presence,
}: {
  name: string
  poolPlayerId?: string
  ranking?: PlayerRankingRow
  honor?: PlayerHonorEntry
  executioner?: RankingHonors['executioner']
  compact?: boolean
  alignEnd?: boolean
  presence?: 'present' | 'absent'
}) {
  const { t } = useTranslation()
  const { league, leaguePath } = useLeague()
  const { quietHonors } = useLeagueHolidayTheme()
  const isRankedLeague = usesRanked(league)
  const theme = !quietHonors && honor ? getExclusiveHonorTheme(honor) : null

  const avatarRing = quietHonors
    ? ''
    : honor?.podium?.kind === 'top1'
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
              : executioner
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
            <RankedBadge
              className={quietHonors ? 'w-5.5 sm:w-6.5' : 'w-5.5 drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] sm:w-7'}
              score={ranking.ranked.rp}
            />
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
      const rankPillClass = quietHonors
        ? 'border-ds-border-subtle bg-ds-elevated text-ds-muted'
        : ranking.rank === 1
          ? 'border-amber-300/75 bg-amber-950/90 text-amber-100'
          : ranking.rank === 2
            ? 'border-[#d86e58]/70 bg-[#1a150b]/90 text-[#ffc6b6]'
            : ranking.rank === 3
              ? 'border-[#84aecc]/55 bg-slate-900/90 text-[#bdd4e6]'
              : 'border-slate-700 bg-slate-900/85 text-slate-300'
      return (
        <span
          aria-hidden="true"
          className={`${quietHonors ? 'font-sans' : 'font-serif-crest'} grid size-5 shrink-0 place-items-center rounded-full border text-[10px] font-bold sm:size-6 ${rankPillClass}`}
        >
          {ranking.rank}
        </span>
      )
    }

    return null
  })()

  const layout = `ds-interactive relative flex min-h-11 min-w-0 items-center gap-2 rounded-lg px-1 ${alignEnd ? 'sm:flex-row-reverse sm:text-right' : ''} ${presence === 'absent' ? 'opacity-50' : ''}`
  const presenceDot = presence ? (
    <>
      <span
        aria-hidden="true"
        data-player-presence={presence}
        className={`size-2 shrink-0 rounded-full ${
          presence === 'present'
            ? quietHonors
              ? 'bg-ds-accent'
              : 'bg-[#34D399] shadow-[0_0_6px_rgba(52,211,153,0.75)]'
            : 'bg-[#F87171] ring-2 ring-[#F87171]/30'
        }`}
      />
      <span className="sr-only"> ({t(presence === 'present' ? 'live.present' : 'live.notPresent')})</span>
    </>
  ) : null
  const content = (
    <>
      <span className={`inline-flex shrink-0 items-center gap-1.5 ${alignEnd ? 'sm:flex-row-reverse' : ''}`}>
        {!(compact && ranking?.ranked) && crestNode}
        <PlayerAvatar
          name={name}
          avatarUrl={ranking?.avatarUrl}
          size={!quietHonors && (honor || executioner) ? 'md' : 'sm'}
          tone="dark"
          className={avatarRing}
        />
      </span>
      <span className={`flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 ${alignEnd ? 'sm:justify-end' : ''}`}>
        <span className={`flex min-w-0 items-center gap-1.5 ${alignEnd ? 'sm:flex-row-reverse' : ''}`}>
          {presenceDot}
          <span
            data-match-player-name
            className={`min-w-0 text-[15px] leading-snug font-bold [overflow-wrap:anywhere] sm:truncate ${
              quietHonors ? 'text-ds-text' : 'text-[#F8FAFC] drop-shadow-[0_1px_5px_rgba(0,0,0,.98)]'
            }`}
          >
            {name}
          </span>
          <RankedStreak ranked={ranking?.ranked} />
        </span>
        <PlayerHonors compact={compact} entry={honor} executioner={executioner} />
      </span>
    </>
  )

  return poolPlayerId ? (
    <Link
      to={leaguePath(`/players/${poolPlayerId}`)}
      onClick={(event) => event.stopPropagation()}
      className={`${layout} group hover:bg-white/6 hover:underline decoration-[#34D399]/70 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#34D399]`}
    >
      {content}
    </Link>
  ) : <div className={layout}>{content}</div>
}
