import { usesRanked } from '../lib/ranked'
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { RecordResultForm } from './RecordResultForm'
import { DuelMatchPlayerReplacement } from './DuelMatchPlayerReplacement'
import { MatchCardTrim, MatchHonorBackdrop, MatchPlayerRow } from './MatchHonorFx'
import {
  matchCardFallbackBg,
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
import type { MatchWithTeams, PlayerRankingRow } from '../types'
import type { RankingHonors } from '../lib/rankingHonors'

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
  const borderClass = hasSupreme
    ? 'border-amber-300/45 shadow-[0_12px_32px_rgba(0,0,0,0.58)]'
    : hasReaper
      ? 'border-red-400/45 shadow-[0_12px_32px_rgba(0,0,0,0.62)]'
      : hasHonor
        ? 'border-[#c8aa6e]/40 shadow-[0_10px_26px_rgba(0,0,0,0.52)]'
        : 'border-slate-700/80 shadow-md shadow-black/35'

  return (
    <div
      ref={cardRef}
      data-match-honor={hasHonor ? 'true' : undefined}
      className={`relative isolate overflow-hidden rounded-xl border bg-[#0b111e] p-4 text-slate-100 sm:p-5 ${borderClass}`}
      style={
        hasHonor
          ? ({
              backgroundColor: '#090b10',
              backgroundImage: matchCardFallbackBg(leftHonor, rightHonor),
              '--gleam-dur': hasSupreme ? '3.2s' : '4.6s',
            } as CSSProperties)
          : undefined
      }
    >
      {hasHonor ? <MatchHonorBackdrop left={leftHonor} right={rightHonor} /> : null}
      {hasHonor ? <MatchCardTrim left={leftHonor} right={rightHonor} /> : null}

      <div className="relative z-20 mb-3.5 space-y-1">
        <div className="flex items-start justify-between gap-3">
          {gameLabel ? (
            <span className="min-w-0 text-xs font-bold text-emerald-300 [overflow-wrap:anywhere] drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
              {gameLabel}
            </span>
          ) : null}
          <div className="ml-auto shrink-0">
            <StatusBadge status={match.status} />
          </div>
        </div>
        {recordedLabel && (
          <p className="text-xs font-medium text-slate-400">{recordedLabel}</p>
        )}
      </div>

      <div className="relative z-20 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch gap-2 sm:items-center sm:gap-3">
        <TeamPanel
          team={match.home_team}
          rankingsById={rankingsById}
          honors={honors}
          showBetting={Boolean(leftHonor.primaryEntry?.betting)}
          isWinner={isFinished && match.winner_team_id === match.home_team_id}
        />
        <div className="shrink-0 self-center text-center">
          {isFinished ? (
            <div
              className={`rounded-xl border px-2.5 py-1.5 shadow-lg ${
                hasHonor
                  ? 'border-[#d4b678]/50 bg-[#070a12]/90'
                  : 'border-slate-700 bg-[#070a12]/90'
              }`}
            >
              <p className="text-xl font-black tracking-tight text-white tabular-nums sm:text-xl">
                {match.home_score ?? '-'} : {match.away_score ?? '-'}
              </p>
            </div>
          ) : (
            <span
              className={`font-serif-crest grid size-9 place-items-center rounded-full border text-[11px] font-black tracking-wider shadow-lg ${
                hasHonor
                  ? 'border-[#d4b678]/70 bg-[#090d18]/95 text-[#f4e4bc]'
                  : 'border-slate-700 bg-[#070a12]/95 text-slate-300'
              }`}
            >
              {t('common.vs')}
            </span>
          )}
        </div>
        <TeamPanel
          team={match.away_team}
          rankingsById={rankingsById}
          honors={honors}
          showBetting={Boolean(rightHonor.primaryEntry?.betting)}
          isWinner={isFinished && match.winner_team_id === match.away_team_id}
          alignEnd
        />
      </div>

      {isFinished && match.winner && (
        <p className="relative z-20 mt-2.5 text-center text-xs font-semibold text-emerald-300 [overflow-wrap:anywhere] drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
          {t('matches.teamWins', { name: match.winner.name })}
        </p>
      )}

      {probability && (
        <div className="relative z-20">
          <WinProbability
            homeTeamName={match.home_team.name}
            awayTeamName={match.away_team.name}
            homeTeamColor={match.home_team.color}
            awayTeamColor={match.away_team.color}
            homeProbability={probability.home}
            homeRating={probability.homeRating}
            awayRating={probability.awayRating}
          />
        </div>
      )}

      <div className="relative z-20">
        {betting}
        {waitingForFirstGame && match.status === 'scheduled' ? <p className="mt-3 text-sm text-slate-300">{t('leagueDuel.waitingForFirstGame')}</p> : null}
        {match.status === 'cancelled' ? <p className="mt-4 text-sm text-slate-400">{t('record.cancelledMatchNote')}</p> : null}
        {canEdit && canReplaceDuelMatchPlayer(match) && <DuelMatchPlayerReplacement match={match} />}
        {canEdit && match.status === 'scheduled' && <RecordResultForm match={match} />}

        {canEdit && isFinished && !editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="mt-4 min-h-11 w-full rounded-lg border border-slate-700 bg-slate-900/90 px-4 py-3 text-sm font-semibold text-emerald-300 hover:border-emerald-500/50 hover:bg-slate-800 sm:py-2"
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
    <div className="mt-4 border-t border-white/10 pt-3">
      <div className="mb-1.5 grid grid-cols-2 items-center gap-x-2 gap-y-1 text-xs sm:grid-cols-[1fr_auto_1fr] sm:gap-x-3">
        <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-slate-100">
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full ring-1 ring-white/25" style={{ backgroundColor: homeTeamColor }} />
          {homePercent}% {!hidden && <span className="font-normal text-slate-400">({Math.round(homeRating)})</span>}
        </span>
        <span className="col-span-2 row-start-1 text-center text-[11px] font-medium uppercase tracking-wide text-slate-400 sm:col-span-1 sm:col-start-2">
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

function TeamPanel({
  team,
  rankingsById,
  honors,
  showBetting,
  isWinner,
  alignEnd = false,
}: {
  team: {
    name: string
    color: string
    players?: { name: string; pool_player_id?: string; rating?: number }[]
  }
  rankingsById: Map<string, PlayerRankingRow>
  honors: RankingHonors
  showBetting: boolean
  isWinner: boolean
  alignEnd?: boolean
}) {
  const players = team.players ?? []
  return (
    <div
      className={`min-w-0 rounded-lg bg-slate-950/50 px-2.5 py-2 sm:flex-1 sm:bg-transparent sm:px-0 sm:py-0 ${
        alignEnd ? 'border-r-2 pr-2.5 text-right' : 'border-l-2 pl-2.5'
      }`}
      style={{ borderColor: team.color || '#10b981' }}
    >
      <div className={`mb-1.5 flex items-center gap-1.5 ${alignEnd ? 'justify-end' : ''}`}>
        {!alignEnd ? (
          <span
            aria-hidden="true"
            className="size-2 shrink-0 rounded-full ring-1 ring-white/25"
            style={{ backgroundColor: team.color }}
          />
        ) : null}
        <span
          className={`min-w-0 truncate text-[11px] font-extrabold tracking-wide uppercase drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] ${
            isWinner ? 'text-emerald-300' : 'text-slate-300'
          }`}
        >
          {team.name}
        </span>
        {alignEnd ? (
          <span
            aria-hidden="true"
            className="size-2 shrink-0 rounded-full ring-1 ring-white/25"
            style={{ backgroundColor: team.color }}
          />
        ) : null}
      </div>
      {players.length > 0 ? (
        <div className="space-y-1.5">
          {players.map((player, index) => (
            <MatchPlayerRow
              key={`${player.pool_player_id ?? player.name}-${index}`}
              name={player.name}
              poolPlayerId={player.pool_player_id}
              ranking={player.pool_player_id ? rankingsById.get(player.pool_player_id) : undefined}
              honor={player.pool_player_id ? honors.byPlayerId[player.pool_player_id] : undefined}
              alignEnd={alignEnd}
              showBetting={showBetting}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}
