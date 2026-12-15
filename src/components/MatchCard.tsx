import { MixerMatchPlayerReplacement } from './MixerMatchPlayerReplacement'
import { usesRanked } from '../lib/ranked'
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { RecordResultForm } from './RecordResultForm'
import { DuelMatchPlayerReplacement } from './DuelMatchPlayerReplacement'
import { MatchCardTrim } from './MatchHonorFx'
import { MatchTeams } from './MatchTeams'
import {
  resolveSideHonor,
  useMatchPlayerMeta,
} from '../hooks/useMatchPlayerMeta'
import { useSeason } from '../context/SeasonContext'
import { useAuth } from '../context/AuthContext'
import { useLeague } from '../context/LeagueContext'
import { formatMatchDate } from '../lib/formatDate'
import { calculateMatchProbability } from '../lib/matchProbability'
import { canReplaceDuelMatchPlayer } from '../lib/duelMatchReplacement'
import { duelFixtureGameLabel } from '../lib/duelFixtureGames'
import type { MatchWithTeams } from '../types'

interface MatchCardProps {
  match: MatchWithTeams
  showForm?: boolean
  waitingForFirstGame?: boolean
  betting?: ReactNode
}

function StatusBadge({ status }: { status: MatchWithTeams['status'] }) {
  const { t } = useTranslation()
  const styles = {
    scheduled: 'border border-sky-400/35 bg-sky-950/75 text-sky-200',
    completed: 'border border-emerald-400/35 bg-emerald-950/75 text-emerald-200',
    forfeit: 'border border-rose-400/40 bg-rose-950/75 text-rose-200',
    cancelled: 'border border-slate-600/60 bg-slate-900/80 text-slate-400',
  }
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${styles[status]}`}>
      {t(`status.${status}`)}
    </span>
  )
}

export function MatchCard({ match, showForm = true, waitingForFirstGame = false, betting }: MatchCardProps) {
  const { t, i18n } = useTranslation()
  const { isAdmin } = useAuth()
  const { league } = useLeague()
  const { isSelectedSeasonActive, selectedSeason } = useSeason()
  const { rankingsById, honors } = useMatchPlayerMeta()
  const [editing, setEditing] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)

  const isFinished = match.status === 'completed' || match.status === 'forfeit'
  const canEdit = isAdmin && league.status === 'active' && showForm && isSelectedSeasonActive && !waitingForFirstGame
  const gameLabel = duelFixtureGameLabel(t, match, selectedSeason?.duel_draft_plan?.settings.gamesPerFixture)
  const probability = match.status === 'scheduled'
    ? calculateMatchProbability(match.home_team, match.away_team)
    : null

  const recordedLabel = isFinished
    ? formatMatchDate(match.result_recorded_at, i18n.language)
    : null

  const homeIds = (match.home_team.players ?? []).map((p) => p.pool_player_id)
  const awayIds = (match.away_team.players ?? []).map((p) => p.pool_player_id)
  const leftHonor = resolveSideHonor(homeIds, honors)
  const rightHonor = resolveSideHonor(awayIds, honors)
  const hasHonor = leftHonor.hasHonor || rightHonor.hasHonor
  const hasSupreme = leftHonor.podiumMode === 1 || rightHonor.podiumMode === 1
  const hasReaper = leftHonor.giantSlayerStage > 0 || rightHonor.giantSlayerStage > 0
  const hasFrostbite = leftHonor.frostbiteStage > 0 || rightHonor.frostbiteStage > 0
  const hasExecutioner = leftHonor.executionerStage > 0 || rightHonor.executionerStage > 0
  const hasOracle = Boolean(leftHonor.primaryEntry?.betting || rightHonor.primaryEntry?.betting)
  const borderClass = hasSupreme
    ? 'border-amber-300/45 shadow-[0_12px_32px_rgba(0,0,0,0.58)]'
    : hasReaper
      ? 'border-red-400/45 shadow-[0_12px_32px_rgba(0,0,0,0.62)]'
      : hasFrostbite
        ? 'border-sky-400/50 shadow-[0_12px_32px_rgba(2,132,199,0.28)]'
        : hasExecutioner
          ? 'border-violet-400/50 shadow-[0_12px_32px_rgba(126,34,206,0.30)]'
          : hasOracle
            ? 'border-emerald-400/50 shadow-[0_12px_32px_rgba(6,78,59,0.34)]'
            : hasHonor
              ? 'border-[#c8aa6e]/40 shadow-[0_10px_26px_rgba(0,0,0,0.52)]'
              : 'border-slate-700/80 shadow-md shadow-black/35'

  const hasFooterControls = Boolean(
    probability ||
      betting ||
      (waitingForFirstGame && match.status === 'scheduled') ||
      match.status === 'cancelled' ||
      (canEdit && canReplaceDuelMatchPlayer(match)) ||
      (canEdit && match.status === 'scheduled') ||
      (canEdit && isFinished),
  )

  return (
    <div
      ref={cardRef}
      data-match-honor={hasHonor ? 'true' : undefined}
      className={`relative isolate overflow-hidden rounded-xl border bg-[#0b111e] text-slate-100 ${borderClass}`}
      style={
        hasHonor
          ? ({
              '--gleam-dur': hasSupreme ? '3.2s' : '4.6s',
            } as CSSProperties)
          : undefined
      }
    >
      {hasHonor ? <MatchCardTrim left={leftHonor} right={rightHonor} /> : null}

      <div className="relative z-20 flex items-center justify-between gap-2.5 border-b border-slate-800/80 bg-[#080c15] px-3.5 py-2 sm:px-4">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          {gameLabel ? (
            <span className="min-w-0 text-xs font-bold text-emerald-300 [overflow-wrap:anywhere]">
              {gameLabel}
            </span>
          ) : null}
          {recordedLabel ? (
            <span className="text-[11px] font-medium text-slate-400">
              {gameLabel ? '· ' : ''}
              {recordedLabel}
            </span>
          ) : null}
        </div>
        <div className="ml-auto shrink-0">
          <StatusBadge status={match.status} />
        </div>
      </div>

      <MatchTeams match={match} rankingsById={rankingsById} honors={honors} left={leftHonor} right={rightHonor} showScore={isFinished} />

      {isFinished && match.winner ? (
        <p className="relative z-20 border-t border-emerald-500/20 bg-emerald-950/20 px-4 py-1.5 text-center text-xs font-semibold text-emerald-300 [overflow-wrap:anywhere]">
          {t('matches.teamWins', { name: match.winner.name })}
        </p>
      ) : null}

      {hasFooterControls ? (
        <div className="relative z-20 border-t border-slate-800/80 bg-[#080c15] px-3.5 py-3 sm:px-4">
          {probability ? (
            <WinProbability
              homeTeamName={match.home_team.name}
              awayTeamName={match.away_team.name}
              homeTeamColor={match.home_team.color}
              awayTeamColor={match.away_team.color}
              homeProbability={probability.home}
              homeRating={probability.homeRating}
              awayRating={probability.awayRating}
            />
          ) : null}

          {betting}
          {waitingForFirstGame && match.status === 'scheduled' ? <p className="mt-3 text-sm text-slate-300">{t('leagueDuel.waitingForFirstGame')}</p> : null}
          {match.status === 'cancelled' ? <p className="text-sm text-slate-400">{t('record.cancelledMatchNote')}</p> : null}
          {canEdit && selectedSeason?.format === 'mixer' && <MixerMatchPlayerReplacement season={selectedSeason} match={match} />}
          {canEdit && canReplaceDuelMatchPlayer(match) && <DuelMatchPlayerReplacement match={match} />}
          {canEdit && match.status === 'scheduled' && <RecordResultForm match={match} />}

          {canEdit && isFinished && !editing && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="min-h-11 w-full rounded-lg border border-slate-700 bg-slate-900/90 px-4 py-3 text-sm font-semibold text-emerald-300 hover:border-emerald-500/50 hover:bg-slate-800 sm:py-2"
            >
              {t('matches.editResult')}
            </button>
          )}

          {canEdit && isFinished && editing && (
            <RecordResultForm
              match={match}
              editing
              onDone={() => setEditing(false)}
            />
          )}
        </div>
      ) : null}
    </div>
  )
}

function WinProbability({
  homeTeamName,
  awayTeamName,
  homeTeamColor,
  awayTeamColor,
  homeProbability,
  homeRating,
  awayRating,
}: {
  homeTeamName: string
  awayTeamName: string
  homeTeamColor: string
  awayTeamColor: string
  homeProbability: number
  homeRating: number
  awayRating: number
}) {
  const { t } = useTranslation()
  const hidden = usesRanked(useLeague().league.id)
  const homePercent = Math.round(homeProbability * 100)
  const awayPercent = 100 - homePercent

  return (
    <div>
      <div className="mb-1.5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-2 text-xs sm:gap-x-3">
        <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-slate-100">
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full ring-1 ring-white/25" style={{ backgroundColor: homeTeamColor }} />
          {homePercent}% {!hidden && <span className="font-normal text-slate-400">({Math.round(homeRating)})</span>}
        </span>
        <span className="text-center text-[10px] font-medium uppercase tracking-wide text-slate-400 sm:text-[11px]">
          {t('matches.winProbability')}
        </span>
        <span className="inline-flex min-w-0 items-center justify-end gap-1.5 text-right font-semibold text-slate-100">
          {awayPercent}% {!hidden && <span className="font-normal text-slate-400">({Math.round(awayRating)})</span>}
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full ring-1 ring-white/25" style={{ backgroundColor: awayTeamColor }} />
        </span>
      </div>
      <div
        className="flex h-2 overflow-hidden rounded-full bg-slate-900/90 ring-1 ring-white/10"
        role="img"
        aria-label={t('matches.probabilityLabel', {
          homeTeam: homeTeamName,
          homePercent,
          awayTeam: awayTeamName,
          awayPercent,
        })}
      >
        <div
          className="transition-[width]"
          style={{ width: `${homePercent}%`, backgroundColor: homeTeamColor }}
        />
        <div className="flex-1" style={{ backgroundColor: awayTeamColor }} />
      </div>
      <p className="mt-1 text-center text-[10px] text-slate-400">
        {t('matches.averageRating')}
      </p>
    </div>
  )
}
