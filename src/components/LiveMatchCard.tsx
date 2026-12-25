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
  playing: 'border-[#F87171]/60 bg-[#111C2E]',
  next: 'border-amber-400/50 bg-[#111C2E]',
  available: 'border-[#34D399]/35 bg-[#111C2E]',
  waiting: 'border-dashed border-[#64748B]/75 bg-[#09101C]',
}

const headerToneClasses = {
  playing: 'border-[#F87171]/35 bg-[#31161C] text-rose-100',
  next: 'border-amber-400/30 bg-[#261E13] text-amber-100',
  available: 'border-[#2B3D58] bg-[#19283D]/75 text-[#F8FAFC]',
  waiting: 'border-dashed border-[#475569]/70 bg-[#0F172A]/90 bg-[repeating-linear-gradient(-45deg,rgba(100,116,139,0.14)_0px,rgba(100,116,139,0.14)_6px,transparent_6px,transparent_12px)] text-[#94A3B8]',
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
  const { rankingsById, honors } = useMatchPlayerMeta()
  const cardRef = useRef<HTMLElement>(null)
  const gameLabel = duelFixtureGameLabel(t, match, selectedSeason?.duel_draft_plan?.settings.gamesPerFixture)
  const isWaiting = tone === 'waiting'

  const homePlayers = match.home_team.players ?? []
  const awayPlayers = match.away_team.players ?? []
  const leftHonor = resolveSideHonor(homePlayers.map((p) => p.pool_player_id), honors)
  const rightHonor = resolveSideHonor(awayPlayers.map((p) => p.pool_player_id), honors)
  const hasHonor = !isWaiting && (leftHonor.hasHonor || rightHonor.hasHonor)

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
      className={`relative isolate overflow-hidden rounded-2xl border text-[#F8FAFC] ${toneClasses[tone]}`}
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
            <span aria-hidden="true" className="inline-block size-2 shrink-0 animate-pulse rounded-full bg-[#F87171]" />
          ) : tone === 'available' ? (
            <span aria-hidden="true" className="inline-block size-2 shrink-0 rounded-full bg-[#34D399]" />
          ) : isWaiting ? (
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              className="size-3.5 shrink-0 text-[#94A3B8]"
            >
              <circle cx="8" cy="8" r="6.25" />
              <path d="M8 4.75V8l2.25 1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : null}
          <span className="text-sm font-semibold [overflow-wrap:anywhere]">
            {label}
            {label && gameLabel ? <span className="normal-case opacity-85"> · {gameLabel}</span> : gameLabel}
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
            isWaiting ? 'border-dashed border-[#475569]/60 bg-[#070C15]' : 'border-[#2B3D58] bg-[#0B1422]'
          }`}
        >
          {actions ? <div className="flex flex-wrap gap-2.5">{actions}</div> : null}
          {allowPlayerReplacement && selectedSeason?.format === 'mixer' && <MixerMatchPlayerReplacement season={selectedSeason} match={match} />}
          {allowPlayerReplacement && canReplaceDuelMatchPlayer(match) && <DuelMatchPlayerReplacement match={match} />}

          {showResultForm ? (
            <>
              <p className={`text-center text-xs text-[#B6C2D4] ${actions ? 'mt-3' : ''}`}>{t('live.quickEntryHint')}</p>
              <RecordResultForm match={match} compact onSaved={onSaved} />
            </>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}
