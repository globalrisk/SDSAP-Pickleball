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
  playing: 'border-rose-500/60 ring-1 ring-rose-500/30 shadow-[0_0_28px_rgba(244,63,94,0.16)]',
  next: 'border-amber-400/45 ring-1 ring-amber-400/20',
  available: 'border-slate-700/80',
  waiting: 'border-slate-800 opacity-85',
}

const headerToneClasses = {
  playing: 'border-rose-500/30 bg-rose-950/55 text-rose-100',
  next: 'border-amber-400/25 bg-amber-950/40 text-amber-200',
  available: 'border-slate-800 bg-slate-900/75 text-emerald-300',
  waiting: 'border-slate-800 bg-slate-900/65 text-slate-400',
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
      className={`relative isolate overflow-hidden rounded-2xl border bg-[#0b111e] text-slate-100 shadow-lg ${toneClasses[tone]}`}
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
          {tone === 'playing' ? <span aria-hidden="true" className="mr-2 inline-block size-2 animate-pulse rounded-full bg-rose-500 align-middle shadow-[0_0_8px_#f43f5e]" /> : null}
          {label}
          {gameLabel ? <span className="normal-case opacity-85"> · {gameLabel}</span> : null}
        </span>
      </div>

      <MatchTeams match={match} rankingsById={rankingsById} honors={honors} left={leftHonor} right={rightHonor} />

      {hasFooter ? (
        <div className="relative z-20 border-t border-slate-800/80 bg-[#080c15] p-3 sm:p-4">
          {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
          {allowPlayerReplacement && selectedSeason?.format === 'mixer' && <MixerMatchPlayerReplacement season={selectedSeason} match={match} />}
          {allowPlayerReplacement && canReplaceDuelMatchPlayer(match) && <DuelMatchPlayerReplacement match={match} />}

          {showResultForm ? (
            <>
              <p className={`text-center text-xs text-slate-400 ${actions ? 'mt-3' : ''}`}>{t('live.quickEntryHint')}</p>
              <RecordResultForm match={match} compact onSaved={onSaved} />
            </>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}
