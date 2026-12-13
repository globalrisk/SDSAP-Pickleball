import { useRef, type CSSProperties, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { RecordResultForm, type SavedMatchResult } from './RecordResultForm'
import { DuelMatchPlayerReplacement } from './DuelMatchPlayerReplacement'
import { MatchCardTrim, MatchHonorBackdrop, MatchPlayerRow } from './MatchHonorFx'
import {
  matchCardFallbackBg,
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

  return (
    <article
      ref={cardRef}
      className={`relative isolate overflow-hidden rounded-2xl border bg-[#0b111e] text-slate-100 shadow-lg ${toneClasses[tone]}`}
      style={
        hasHonor
          ? ({
              backgroundColor: '#090b10',
              backgroundImage: matchCardFallbackBg(leftHonor, rightHonor),
              '--gleam-dur': '3.4s',
            } as CSSProperties)
          : undefined
      }
    >
      {hasHonor ? <MatchHonorBackdrop left={leftHonor} right={rightHonor} /> : null}
      {hasHonor ? <MatchCardTrim left={leftHonor} right={rightHonor} /> : null}

      <div className={`relative z-20 flex items-center border-b px-4 py-2.5 ${headerToneClasses[tone]}`}>
        <span className="text-xs font-bold uppercase tracking-wider [overflow-wrap:anywhere]">
          {tone === 'playing' ? <span aria-hidden="true" className="mr-2 inline-block size-2 animate-pulse rounded-full bg-rose-500 align-middle shadow-[0_0_8px_#f43f5e]" /> : null}
          {label}
          {gameLabel ? <span className="normal-case opacity-85"> · {gameLabel}</span> : null}
        </span>
      </div>

      <div className="relative z-20 p-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2.5 sm:gap-3">
          <div className="min-w-0 border-l-2 pl-2.5" style={{ borderColor: match.home_team.color || '#10b981' }}>
            <div className="mb-1.5 truncate text-[11px] font-extrabold tracking-wide text-slate-300 uppercase">
              {match.home_team.name}
            </div>
            <div className="space-y-1.5">
              {homePlayers.map((player, index) => (
                <MatchPlayerRow
                  key={`${player.pool_player_id ?? player.name}-${index}`}
                  name={player.name}
                  poolPlayerId={player.pool_player_id}
                  ranking={player.pool_player_id ? rankingsById.get(player.pool_player_id) : undefined}
                  showBetting={Boolean(leftHonor.primaryEntry?.betting)}
                  honor={player.pool_player_id ? honors.byPlayerId[player.pool_player_id] : undefined}
                />
              ))}
            </div>
          </div>

          <span
            className={`font-serif-crest grid size-9 shrink-0 place-items-center rounded-full border text-[11px] font-black tracking-wider uppercase shadow-lg ${
              hasHonor
                ? 'border-[#d4b678]/70 bg-[#090d18]/95 text-[#f4e4bc]'
                : 'border-slate-700 bg-[#070a12]/95 text-slate-300'
            }`}
          >
            {t('common.vs')}
          </span>

          <div className="min-w-0 border-r-2 pr-2.5 text-right" style={{ borderColor: match.away_team.color || '#38bdf8' }}>
            <div className="mb-1.5 truncate text-[11px] font-extrabold tracking-wide text-slate-300 uppercase">
              {match.away_team.name}
            </div>
            <div className="space-y-1.5">
              {awayPlayers.map((player, index) => (
                <MatchPlayerRow
                  key={`${player.pool_player_id ?? player.name}-${index}`}
                  name={player.name}
                  poolPlayerId={player.pool_player_id}
                  ranking={player.pool_player_id ? rankingsById.get(player.pool_player_id) : undefined}
                  showBetting={Boolean(rightHonor.primaryEntry?.betting)}
                  honor={player.pool_player_id ? honors.byPlayerId[player.pool_player_id] : undefined}
                  alignEnd
                />
              ))}
            </div>
          </div>
        </div>

        {actions ? <div className="mt-4 flex flex-wrap gap-2">{actions}</div> : null}
        {allowPlayerReplacement && canReplaceDuelMatchPlayer(match) && <DuelMatchPlayerReplacement match={match} />}

        {showResultForm ? (
          <>
            <p className="mt-4 text-center text-xs text-slate-400">{t('live.quickEntryHint')}</p>
            <RecordResultForm match={match} compact onSaved={onSaved} />
          </>
        ) : null}
      </div>
    </article>
  )
}
