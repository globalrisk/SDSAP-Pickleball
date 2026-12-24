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
  label: string
  tone?: 'playing' | 'next' | 'available' | 'waiting'
  showResultForm?: boolean
  allowPlayerReplacement?: boolean
  actions?: ReactNode
  onSaved?: (result: SavedMatchResult) => void
}

const toneClasses = {
  playing: 'border-[#F87171]/60 ring-1 ring-[#F87171]/30 shadow-[0_12px_30px_-10px_rgba(248,113,113,0.22)]',
  next: 'border-amber-400/50 ring-1 ring-amber-400/20',
  available: 'border-[#2B3D58]',
  waiting: 'border-[#2B3D58]/70 opacity-85',
}

const headerToneClasses = {
  playing: 'border-[#F87171]/35 bg-[#31161C] text-rose-100',
  next: 'border-amber-400/30 bg-[#261E13] text-amber-100',
  available: 'border-[#2B3D58] bg-[#19283D]/75 text-[#34D399]',
  waiting: 'border-[#2B3D58] bg-[#19283D]/45 text-[#B6C2D4]',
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

  const homePlayers = match.home_team.players ?? []
  const awayPlayers = match.away_team.players ?? []
  const leftHonor = resolveSideHonor(homePlayers.map((p) => p.pool_player_id), honors)
  const rightHonor = resolveSideHonor(awayPlayers.map((p) => p.pool_player_id), honors)
  const hasHonor = leftHonor.hasHonor || rightHonor.hasHonor

  const hasFooter = Boolean(
    actions ||
      (allowPlayerReplacement && (selectedSeason?.format === 'mixer' || canReplaceDuelMatchPlayer(match))) ||
      showResultForm,
  )

  return (
    <article
      ref={cardRef}
      className={`relative isolate overflow-hidden rounded-2xl border bg-[#111C2E] text-[#F8FAFC] shadow-[0_10px_28px_-12px_rgba(2,6,23,0.72)] ${toneClasses[tone]}`}
      style={
        hasHonor
          ? ({
              '--gleam-dur': '3.4s',
            } as CSSProperties)
          : undefined
      }
    >
      {hasHonor ? <MatchCardTrim left={leftHonor} right={rightHonor} /> : null}

      <div className={`relative z-20 flex items-center border-b px-4 py-2.5 ${headerToneClasses[tone]}`}>
        <span className="text-xs font-bold uppercase tracking-wider [overflow-wrap:anywhere]">
          {tone === 'playing' ? <span aria-hidden="true" className="mr-2 inline-block size-2 animate-pulse rounded-full bg-[#F87171] align-middle shadow-[0_0_8px_#F87171]" /> : null}
          {label}
          {gameLabel ? <span className="normal-case opacity-85"> · {gameLabel}</span> : null}
        </span>
      </div>

      <MatchTeams match={match} rankingsById={rankingsById} honors={honors} left={leftHonor} right={rightHonor} />

      {hasFooter ? (
        <div className="relative z-20 border-t border-[#2B3D58] bg-[#0B1422] p-3.5 sm:p-4">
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
