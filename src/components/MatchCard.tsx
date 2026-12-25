import { orientedMatch } from '../lib/matchFeed'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { restoreMatch } from '../lib/api'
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
import { Button, StatusBadge as UiStatusBadge, type StatusTone } from './ui'

interface MatchCardProps {
  match: MatchWithTeams
  focusPlayer?: string
  showForm?: boolean
  waitingForFirstGame?: boolean
  betting?: ReactNode
}

function RestoreMatchButton({ match }: { match: MatchWithTeams }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const restore = useMutation({
    mutationFn: () => restoreMatch(match.id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['matches', match.season_id] }),
  })

  return (
    <div>
      <Button fullWidth size="md" loading={restore.isPending} onClick={() => restore.mutate()}>
        {t('record.restoreMatch')}
      </Button>
      <p className="mt-2 text-xs text-[#B6C2D4]">{t('record.restoreHelp')}</p>
      {restore.isError && <p role="alert" className="mt-2 text-sm text-[#F87171]">{t('record.restoreFailed')}</p>}
    </div>
  )
}

function MatchStatusBadge({ status }: { status: MatchWithTeams['status'] }) {
  const { t } = useTranslation()
  const tones: Record<MatchWithTeams['status'], StatusTone> = {
    scheduled: 'info',
    completed: 'success',
    forfeit: 'danger',
    cancelled: 'neutral',
  }
  return <UiStatusBadge tone={tones[status]}>{t(`status.${status}`)}</UiStatusBadge>
}

export function MatchCard({ match, focusPlayer, showForm = true, waitingForFirstGame = false, betting }: MatchCardProps) {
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
  // Keep the stored sides for every write, including score entry and betting.
  const display = focusPlayer ? orientedMatch(match, focusPlayer) : match
  const probability = match.status === 'scheduled'
    ? calculateMatchProbability(display.home_team, display.away_team)
    : null

  const recordedLabel = isFinished
    ? formatMatchDate(match.result_recorded_at, i18n.language)
    : null

  const homeIds = (display.home_team.players ?? []).map((p) => p.pool_player_id)
  const awayIds = (display.away_team.players ?? []).map((p) => p.pool_player_id)
  const leftHonor = resolveSideHonor(homeIds, honors)
  const rightHonor = resolveSideHonor(awayIds, honors)
  const hasHonor = leftHonor.hasHonor || rightHonor.hasHonor
  const hasSupreme = leftHonor.podiumMode === 1 || rightHonor.podiumMode === 1
  const hasReaper = leftHonor.giantSlayerStage > 0 || rightHonor.giantSlayerStage > 0
  const hasFrostbite = leftHonor.frostbiteStage > 0 || rightHonor.frostbiteStage > 0
  const hasExecutioner = leftHonor.executionerStage > 0 || rightHonor.executionerStage > 0
  const hasOracle = Boolean(leftHonor.primaryEntry?.betting || rightHonor.primaryEntry?.betting)
  const borderClass = hasSupreme
    ? 'border-amber-300/55 shadow-[0_12px_32px_rgba(0,0,0,0.58)]'
    : hasReaper
      ? 'border-red-400/55 shadow-[0_12px_32px_rgba(0,0,0,0.62)]'
      : hasFrostbite
        ? 'border-sky-400/55 shadow-[0_12px_32px_rgba(2,132,199,0.28)]'
        : hasExecutioner
          ? 'border-violet-400/55 shadow-[0_12px_32px_rgba(126,34,206,0.30)]'
          : hasOracle
            ? 'border-[#34D399]/60 shadow-[0_12px_32px_rgba(6,78,59,0.34)]'
            : hasHonor
              ? 'border-[#c8aa6e]/50 shadow-[0_10px_26px_rgba(0,0,0,0.52)]'
              : 'border-[#2B3D58] shadow-[0_10px_28px_-12px_rgba(2,6,23,0.72)]'

  const hasFooterControls = Boolean(
    probability ||
      betting ||
      (waitingForFirstGame && match.status === 'scheduled') ||
      match.status === 'cancelled' ||
      (canEdit && canReplaceDuelMatchPlayer(match)) ||
      (canEdit && selectedSeason?.format === 'mixer') ||
      (canEdit && match.status === 'scheduled') ||
      (canEdit && isFinished),
  )

  return (
    <div
      ref={cardRef}
      data-match-honor={hasHonor ? 'true' : undefined}
      className={`relative isolate overflow-hidden rounded-2xl border bg-[#111C2E] text-[#F8FAFC] ${borderClass}`}
      style={
        hasHonor
          ? ({
              '--gleam-dur': hasSupreme ? '3.2s' : '4.6s',
            } as CSSProperties)
          : undefined
      }
    >
      {hasHonor ? <MatchCardTrim left={leftHonor} right={rightHonor} /> : null}

      <div className="relative z-20 flex items-center justify-between gap-3 border-b border-[#2B3D58] bg-[#19283D]/85 px-4 py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          {gameLabel ? (
            <span className="min-w-0 text-xs font-bold text-[#34D399] [overflow-wrap:anywhere] sm:text-sm">
              {gameLabel}
            </span>
          ) : null}
          {recordedLabel ? (
            <span className="text-xs font-medium text-[#B6C2D4]">
              {gameLabel ? '· ' : ''}
              {recordedLabel}
            </span>
          ) : null}
        </div>
        <div className="ml-auto shrink-0">
          <MatchStatusBadge status={match.status} />
        </div>
      </div>

      <MatchTeams match={display} rankingsById={rankingsById} honors={honors} left={leftHonor} right={rightHonor} showScore={isFinished} />

      {isFinished && match.winner ? (
        <p className="relative z-20 border-t border-[#34D399]/25 bg-[#0D2726]/75 px-4 py-2 text-center text-xs font-bold text-[#34D399] [overflow-wrap:anywhere] sm:text-sm">
          {t('matches.teamWins', { name: match.winner.name })}
        </p>
      ) : null}

      {hasFooterControls ? (
        <div className="relative z-20 space-y-3 border-t border-[#2B3D58] bg-[#0D1626] px-4 py-3.5 sm:px-5">
          {probability ? (
            <WinProbability
              homeTeamName={display.home_team.name}
              awayTeamName={display.away_team.name}
              homeTeamColor={display.home_team.color}
              awayTeamColor={display.away_team.color}
              homeProbability={probability.home}
              homeRating={probability.homeRating}
              awayRating={probability.awayRating}
            />
          ) : null}

          {betting}
          {waitingForFirstGame && match.status === 'scheduled' ? <p className="text-sm text-[#B6C2D4]">{t('leagueDuel.waitingForFirstGame')}</p> : null}
          {match.status === 'cancelled' ? <p className="text-sm text-[#B6C2D4]">{t('record.cancelledMatchNote')}</p> : null}
          {canEdit && match.status === 'cancelled' && <RestoreMatchButton match={match} />}
          {canEdit && selectedSeason?.format === 'mixer' && <MixerMatchPlayerReplacement season={selectedSeason} match={match} />}
          {canEdit && canReplaceDuelMatchPlayer(match) && <DuelMatchPlayerReplacement match={match} />}
          {canEdit && match.status === 'scheduled' && <RecordResultForm match={match} awayFirst={display.home_team_id !== match.home_team_id} />}

          {canEdit && isFinished && !editing && (
            <Button variant="secondary" size="md" fullWidth onClick={() => setEditing(true)}>
              {t('matches.editResult')}
            </Button>
          )}

          {canEdit && isFinished && editing && (
            <RecordResultForm
              match={match}
              awayFirst={display.home_team_id !== match.home_team_id}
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
        <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-[#F8FAFC]">
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full ring-1 ring-white/25" style={{ backgroundColor: homeTeamColor }} />
          {homePercent}% {!hidden && <span className="font-normal text-[#B6C2D4]">({Math.round(homeRating)})</span>}
        </span>
        <span className="text-center text-[11px] font-semibold uppercase tracking-wide text-[#B6C2D4]">
          {t('matches.winProbability')}
        </span>
        <span className="inline-flex min-w-0 items-center justify-end gap-1.5 text-right font-semibold text-[#F8FAFC]">
          {awayPercent}% {!hidden && <span className="font-normal text-[#B6C2D4]">({Math.round(awayRating)})</span>}
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full ring-1 ring-white/25" style={{ backgroundColor: awayTeamColor }} />
        </span>
      </div>
      <div
        className="flex h-2 overflow-hidden rounded-full bg-[#19283D] ring-1 ring-[#64748B]/40"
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
      <p className="mt-1.5 text-center text-xs text-[#B6C2D4]">
        {t('matches.averageRating')}
      </p>
    </div>
  )
}
