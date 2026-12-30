import { RankedStreak } from './RankedStreak'
import { useRef, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLeagueHolidayTheme } from '../features/holiday-theme/LeagueHolidayThemeContext'
import { division, PLACEMENTS } from '../lib/ranked'
import { roundRating } from '../lib/ratings'
import {
  getExclusiveHonorTheme,
  visibleBettingHonor,
  type HonorStage,
  type PlayerHonorEntry,
  type RankingHonors,
} from '../lib/rankingHonors'
import type { PlayerRankingRow } from '../types'
import { PlayerAvatar } from './PlayerAvatar'
import { PlayerTitleBadge } from './PlayerTitleBadge'
import { RankedBadge, finishes } from './RankCrest'
import {
  ExclusiveHonorTags,
  ExclusiveRankMedallion,
  ExclusiveShaderBackdrop,
} from './ExclusiveHonorFx'

function fallbackPodiumEntry(rank: number): PlayerHonorEntry {
  if (rank === 1) return { podium: { kind: 'top1', count: 1, stage: 1 }, streak: null }
  if (rank === 2) return { podium: { kind: 'top2' }, streak: null }
  return { podium: { kind: 'top3' }, streak: null }
}

function PodiumCard({
  row,
  to,
  mode,
  isMe,
  honor,
  executionerStage,
  executionerCount,
  totalPodium,
}: {
  row: PlayerRankingRow
  to: string
  mode: 'ranked' | 'rating'
  isMe: boolean
  honor?: PlayerHonorEntry
  executionerStage?: HonorStage
  executionerCount?: number
  totalPodium: number
}) {
  const { t, i18n } = useTranslation()
  const { quietHonors } = useLeagueHolidayTheme()
  const cardRef = useRef<HTMLAnchorElement>(null)

  const rank =
    honor?.podium?.kind === 'top1'
      ? 1
      : honor?.podium?.kind === 'top2'
        ? 2
        : honor?.podium?.kind === 'top3'
          ? 3
          : (row.rank ?? 3)
  const isFirst = rank === 1
  const isSecond = rank === 2
  const visualEntry = honor ?? fallbackPodiumEntry(rank)
  const theme = getExclusiveHonorTheme(visualEntry)

  const rankedState = mode === 'ranked' && !row.provisional ? row.ranked : undefined
  const div = rankedState ? division(rankedState.rp, i18n.language) : null
  const rimColor = div ? finishes[div.index]![0] : theme.trimAccent

  const gridOrderClass =
    totalPodium === 3
      ? isFirst
        ? 'col-span-2 sm:col-span-1 sm:order-2'
        : isSecond
          ? 'sm:order-1'
          : 'sm:order-3'
      : ''

  const cardChromeClass = quietHonors
    ? isFirst
      ? 'border-ds-accent/55 px-4 py-4 sm:py-5'
      : 'border-ds-border-subtle px-3 py-3.5 sm:px-3.5 sm:py-4'
    : isFirst
      ? 'border-amber-300/75 px-4 pt-5 pb-4 shadow-[0_14px_38px_rgba(113,63,18,0.42)] sm:pt-6 sm:pb-5'
      : isSecond
        ? 'border-[#d86e58]/65 px-3 pt-4 pb-3.5 shadow-[0_10px_28px_rgba(0,0,0,0.45)] sm:px-3.5 sm:pt-4 sm:pb-4'
        : 'border-[#84aecc]/45 px-3 pt-3.5 pb-3 shadow-[0_8px_22px_rgba(0,0,0,0.38)] sm:px-3.5'

  const avatarRingClass = quietHonors
    ? ''
    : isFirst
      ? 'ring-2 ring-amber-200/85 shadow-[0_0_16px_rgba(245,180,72,0.55)]'
      : isSecond
        ? 'ring-2 ring-[#d86e58]/80 shadow-[0_0_10px_rgba(180,63,50,0.35)]'
        : 'ring-1 ring-[#84aecc]/65'

  return (
    <Link
      ref={cardRef}
      to={to}
      data-scroll-row={row.id}
      data-members={row.id}
      data-podium-card=""
      data-is-me={isMe ? 'true' : undefined}
      data-podium-honor={honor?.podium?.kind}
      data-giant-slayer-honor={honor?.giantSlayer?.stage}
      data-frostbite-honor={honor?.frostbite?.stage}
      data-streak-honor={honor?.streak?.stage}
      data-betting-honor={visibleBettingHonor(honor)?.stage}
      aria-label={t('rankings.viewProfile', { name: row.name })}
      className={`group relative isolate flex flex-col items-center overflow-hidden border text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
        quietHonors
          ? 'rounded-xl bg-ds-surface hover:bg-ds-elevated'
          : 'rounded-2xl bg-[#090b10] transition-transform hover:-translate-y-0.5'
      } ${gridOrderClass} ${cardChromeClass} ${
        isMe ? 'ring-2 ring-emerald-400/80 ring-offset-2 ring-offset-[#090e1a]' : ''
      }`}
      style={
        quietHonors
          ? undefined
          : ({
              backgroundColor: '#090b10',
              backgroundImage: theme.fallbackBg,
              '--gleam-dur': theme.gleamDur,
            } as CSSProperties)
      }
    >
      {!quietHonors && (honor || executionerStage) ? (
        <ExclusiveShaderBackdrop
          entry={honor ?? { podium: null, streak: null }}
          executionerStage={executionerStage}
          variant="hero"
        />
      ) : null}

      {/* Sculpted top metallic hairline + gleam */}
      {!quietHonors ? (
        <>
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-0 top-0 z-20 ${isFirst ? 'h-[2px]' : 'h-px'}`}
            style={{
              background: isFirst
                ? `linear-gradient(90deg, ${theme.trimColor}33, ${theme.trimColor}ee 20%, ${theme.trimAccent} 50%, ${theme.trimColor}ee 80%, ${theme.trimColor}33)`
                : `linear-gradient(90deg, transparent, ${theme.trimColor}cc 30%, ${theme.trimAccent} 50%, ${theme.trimColor}cc 70%, transparent)`,
            }}
          />
          {honor && theme.frameLevel !== 'quiet' ? (
            <span
              aria-hidden="true"
              className={`honor-edge-gleam pointer-events-none absolute top-0 left-0 z-20 ${
                isFirst ? 'h-[2px] w-2/5' : 'h-px w-1/3'
              }`}
              style={{
                background: `linear-gradient(90deg, transparent, #ffffff, ${theme.trimAccent}, transparent)`,
              }}
            />
          ) : null}
        </>
      ) : null}

      {/* Rank header */}
      <div className="relative z-20 flex items-center justify-center gap-1.5">
        <span
          className={
            quietHonors
              ? `text-xs font-bold tabular-nums ${isFirst ? 'text-ds-accent-soft' : 'text-ds-muted'}`
              : `font-serif-crest tracking-wider uppercase drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] ${
                  isFirst ? 'text-sm font-black' : 'text-xs font-bold'
                }`
          }
          style={quietHonors ? undefined : { color: theme.rankTint }}
        >
          #{rank}
        </span>
        {rankedState && rankedState.movement !== 0 ? (
          <span
            className={`text-[11px] font-bold ${quietHonors ? '' : 'drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]'}`}
            style={{
              color: quietHonors
                ? rankedState.movement > 0
                  ? 'var(--color-ds-accent-soft)'
                  : 'var(--color-ds-danger)'
                : rankedState.movement > 0
                  ? theme.trimAccent
                  : '#fda4af',
            }}
          >
            {rankedState.movement > 0 ? '↑' : '↓'}
            {Math.abs(rankedState.movement)}
          </span>
        ) : null}
      </div>

      {/* Centered crest + circular avatar lockup */}
      <div
        className={`relative z-20 flex items-center justify-center gap-2 ${
          isFirst ? 'mt-2.5 mb-2.5' : 'mt-2 mb-2'
        }`}
      >
        {mode === 'ranked' && rankedState ? (
          <span
            className={`inline-flex ${quietHonors ? '' : theme.crestClass}`}
            style={quietHonors ? undefined : theme.crestStyle}
          >
            <RankedBadge
              className={isFirst ? 'w-14 sm:w-16' : isSecond ? 'w-12 sm:w-13' : 'w-11 sm:w-12'}
              score={rankedState.rp}
            />
          </span>
        ) : (
          <ExclusiveRankMedallion
            rank={row.provisional ? null : row.rank}
            label={row.provisional ? '?' : undefined}
            entry={visualEntry}
          />
        )}
        <PlayerAvatar
          name={row.name}
          avatarUrl={row.avatarUrl}
          size={isFirst ? 'lg' : 'md'}
          tone="dark"
          className={avatarRingClass}
        />
      </div>

      {/* Player name & custom badge */}
      <div className="relative z-20 w-full min-w-0">
        <div
          className={`flex items-center justify-center gap-1 ${
            quietHonors
              ? 'text-sm font-bold tracking-tight text-ds-text sm:text-base'
              : `drop-shadow-[0_1px_6px_rgba(0,0,0,0.98)] ${
                  isFirst
                    ? 'text-base font-extrabold tracking-tight text-white sm:text-[17px]'
                    : isSecond
                      ? 'text-sm font-bold tracking-tight text-[#f4ecdc] sm:text-[15px]'
                      : 'text-sm font-semibold tracking-tight text-[#e5eef6]'
                }`
          }`}
        >
          <span className="truncate">{row.name}</span>
          {mode === 'ranked' && <RankedStreak ranked={rankedState} />}
        </div>
        {row.title ? (
          <div className="flex justify-center">
            <PlayerTitleBadge title={row.title} tone="dark" />
          </div>
        ) : null}
      </div>

      {/* Division / Rating & Score */}
      <div className="relative z-20 mt-1.5 flex flex-col items-center">
        {mode === 'ranked' && rankedState && div ? (
          <>
            <span
              className={`${isFirst ? 'text-sm font-bold' : 'text-xs font-bold'} ${quietHonors ? '' : 'drop-shadow-[0_1px_4px_rgba(0,0,0,0.98)]'}`}
              style={{ color: quietHonors ? 'var(--color-ds-text)' : rimColor }}
            >
              {div.label}
            </span>
            <span className={`mt-0.5 text-[11px] ${quietHonors ? 'text-ds-muted' : 'text-slate-300/85 drop-shadow-[0_1px_4px_rgba(0,0,0,0.98)]'}`}>
              {t('rankings.ratedMatches', { count: row.matchesPlayed })}
            </span>
          </>
        ) : mode === 'ranked' && row.provisional ? (
          <span
            className={`text-xs font-semibold ${quietHonors ? 'text-ds-muted' : 'drop-shadow-[0_1px_4px_rgba(0,0,0,0.98)]'}`}
            style={quietHonors ? undefined : { color: theme.deltaTint }}
          >
            {i18n.language.startsWith('vi') ? 'Phân hạng' : 'Placement'} {row.ranked?.placements?.length ?? 0}/{PLACEMENTS}
          </span>
        ) : mode === 'ranked' ? (
          <span className={`text-[11px] ${quietHonors ? 'text-ds-muted' : 'text-slate-300/85'}`}>
            {t('rankings.ratedMatches', { count: row.matchesPlayed })}
          </span>
        ) : (
          <>
            <span
              className={`tabular-nums ${
                quietHonors
                  ? 'text-base font-bold text-ds-text'
                  : `drop-shadow-[0_1px_5px_rgba(0,0,0,0.98)] ${
                      isFirst ? 'text-lg font-black text-white' : 'text-base font-extrabold text-[#f4f4f8]'
                    }`
              }`}
            >
              {roundRating(row.rating)}
            </span>
            <span className={`text-[11px] ${quietHonors ? 'text-ds-muted' : 'text-slate-300/85 drop-shadow-[0_1px_4px_rgba(0,0,0,0.98)]'}`}>
              {t('rankings.ratedMatches', { count: row.matchesPlayed })}
            </span>
          </>
        )}
      </div>

      {/* Honor tags */}
      {honor || executionerStage ? (
        <div className="relative z-20 mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
          <ExclusiveHonorTags
            entry={honor ?? { podium: null, streak: null }}
            executionerStage={executionerStage}
            executionerCount={executionerCount}
            align="center"
          />
        </div>
      ) : null}
    </Link>
  )
}

export function RankingPodium({
  rows,
  mode,
  honors,
  meId,
  playerPath,
}: {
  rows: PlayerRankingRow[]
  mode: 'ranked' | 'rating'
  honors?: RankingHonors
  meId?: string
  playerPath: (playerId: string) => string
}) {
  if (rows.length === 0) return null

  const gridClass =
    rows.length === 3
      ? 'grid grid-cols-2 gap-2.5 sm:grid-cols-[1fr_1.18fr_1fr] sm:items-end sm:gap-3'
      : rows.length === 2
        ? 'mx-auto grid max-w-2xl grid-cols-1 gap-3 sm:grid-cols-[1.15fr_1fr] sm:items-end'
        : 'mx-auto max-w-sm'

  return (
    <div className={`mb-4 ${gridClass}`}>
      {rows.map((row) => (
        <PodiumCard
          key={row.id}
          row={row}
          to={playerPath(row.id)}
          mode={mode}
          isMe={Boolean(meId && row.id === meId)}
          honor={honors?.byPlayerId[row.id]}
          executionerStage={honors?.executioner && honors.executioner.playerId === row.id ? honors.executioner.stage : undefined}
          executionerCount={honors?.executioner && honors.executioner.playerId === row.id ? honors.executioner.count : undefined}
          totalPodium={rows.length}
        />
      ))}
    </div>
  )
}
