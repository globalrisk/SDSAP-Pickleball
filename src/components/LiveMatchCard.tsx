import { MixerMatchPlayerReplacement } from './MixerMatchPlayerReplacement'
import { useRef, type CSSProperties, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { RecordResultForm, type SavedMatchResult } from './RecordResultForm'
import { DuelMatchPlayerReplacement } from './DuelMatchPlayerReplacement'
import { MatchCardTrim } from './MatchHonorFx'
import { MatchTeams } from './MatchTeams'
import {
  resolveSideHonor,
  useMatchPlayerMeta,
} from '../hooks/useMatchPlayerMeta'
import { canReplaceDuelMatchPlayer } from '../lib/duelMatchReplacement'
import { duelFixtureGameLabel } from '../lib/duelFixtureGames'
import { useSeason } from '../context/SeasonContext'
import { useLeagueHolidayTheme } from '../features/holiday-theme/LeagueHolidayThemeContext'
import type { MatchWithTeams } from '../types'

interface LiveMatchCardProps {
  match: MatchWithTeams
  label?: string
  tone?: 'playing' | 'next' | 'available' | 'waiting'
  showResultForm?: boolean
  allowPlayerReplacement?: boolean
  actions?: ReactNode
  onSaved?: (result: SavedMatchResult) => void
}

const toneClasses = {
  playing: 'ds-card-surface ds-hex-frame border-[#F87171]/60 bg-ds-surface',
  next: 'ds-card-surface ds-hex-frame border-ds-gold/55 bg-ds-surface',
  available: 'ds-card-surface border-ds-accent/35 bg-ds-surface',
  waiting: 'border-dashed border-ds-border/70 bg-ds-bg/85',
}

const headerToneClasses = {
  playing: 'border-[#F87171]/35 bg-gradient-to-r from-[#2E131B] via-[#22121D] to-[#151828] text-rose-100',
  next: 'border-ds-gold/35 bg-gradient-to-r from-[#241C11] via-[#1B1A1E] to-[#121D2D] text-ds-gold-bright',
  available: 'border-ds-border-subtle bg-ds-elevated/80 text-ds-text',
  waiting: 'border-dashed border-ds-border-subtle bg-ds-header/90 bg-[repeating-linear-gradient(-45deg,rgba(100,116,139,0.12)_0px,rgba(100,116,139,0.12)_6px,transparent_6px,transparent_12px)] text-ds-muted',
}

export function LiveMatchCard({
  match,
  label,
  tone = 'available',
  showResultForm = false,
  allowPlayerReplacement = false,
  actions,
  onSaved,
}: LiveMatchCardProps) {
  const { t } = useTranslation()
  const { selectedSeason } = useSeason()
  const { quietHonors } = useLeagueHolidayTheme()
  const { rankingsById, honors } = useMatchPlayerMeta()
  const cardRef = useRef<HTMLElement>(null)
  const gameLabel = duelFixtureGameLabel(t, match, selectedSeason?.duel_draft_plan?.settings.gamesPerFixture)
  const isWaiting = tone === 'waiting'

  const homePlayers = match.home_team.players ?? []
  const awayPlayers = match.away_team.players ?? []
  const leftHonor = resolveSideHonor(homePlayers.map((p) => p.pool_player_id), honors)
  const rightHonor = resolveSideHonor(awayPlayers.map((p) => p.pool_player_id), honors)
  const hasHonor = !isWaiting && !quietHonors && (leftHonor.hasHonor || rightHonor.hasHonor)

  const hasFooter = Boolean(
    actions ||
      (allowPlayerReplacement && (selectedSeason?.format === 'mixer' || canReplaceDuelMatchPlayer(match))) ||
      showResultForm,
  )
  const showHeader = Boolean(label || gameLabel || isWaiting)

  return (
    <article
      ref={cardRef}
      data-live-tone={tone}
      className={`relative isolate overflow-hidden rounded-2xl border text-ds-text ${toneClasses[tone]}`}
      style={
        hasHonor
          ? ({
              '--gleam-dur': '3.4s',
            } as CSSProperties)
          : undefined
      }
    >
      {hasHonor ? <MatchCardTrim left={leftHonor} right={rightHonor} /> : null}

      {showHeader ? (
        <div className={`relative z-20 flex items-center gap-2 border-b px-4 py-2.5 ${headerToneClasses[tone]}`}>
          {tone === 'playing' ? (
            <span aria-hidden="true" className="inline-block size-2 shrink-0 animate-pulse rounded-full bg-[#F87171] shadow-[0_0_8px_rgba(248,113,113,0.85)]" />
          ) : tone === 'available' ? (
            <span aria-hidden="true" className="inline-block size-2 shrink-0 rounded-full bg-ds-accent shadow-[0_0_8px_rgba(46,229,165,0.75)]" />
          ) : isWaiting ? (
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              className="size-3.5 shrink-0 text-ds-muted"
            >
              <circle cx="8" cy="8" r="6.25" />
              <path d="M8 4.75V8l2.25 1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : null}
          <span className="font-[var(--font-display)] text-sm font-bold tracking-wide [overflow-wrap:anywhere]">
            {label}
            {label && gameLabel ? <span className="font-sans font-medium normal-case opacity-85"> · {gameLabel}</span> : gameLabel}
          </span>
        </div>
      ) : null}

      <MatchTeams
        match={match}
        rankingsById={rankingsById}
        honors={honors}
        left={leftHonor}
        right={rightHonor}
        muted={isWaiting}
        showPresence={isWaiting}
      />

      {hasFooter ? (
        <div
          className={`relative z-20 border-t p-3.5 sm:p-4 ${
            isWaiting ? 'border-dashed border-ds-border-subtle bg-ds-bg/90' : 'border-ds-border-subtle bg-ds-header/90'
          }`}
        >
          {actions ? <div className="flex flex-wrap gap-2.5">{actions}</div> : null}
          {allowPlayerReplacement && selectedSeason?.format === 'mixer' && <MixerMatchPlayerReplacement season={selectedSeason} match={match} />}
          {allowPlayerReplacement && canReplaceDuelMatchPlayer(match) && <DuelMatchPlayerReplacement match={match} />}

          {showResultForm ? (
            <div className={actions ? 'mt-3' : undefined}>
              <RecordResultForm match={match} compact onSaved={onSaved} />
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}
