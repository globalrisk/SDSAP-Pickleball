import { Select } from '../components/Select'
import { useConfirm } from '../lib/confirmation'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ArchivedSeasonBanner } from '../components/ArchivedSeasonBanner'
import { LiveMatchCard } from '../components/LiveMatchCard'
import { LeagueTeamDuelScoreboard } from '../components/LeagueTeamDuelScoreboard'
import { ErrorState, LoadingState, SetupBanner } from '../components/Layout'
import type { SavedMatchResult } from '../components/RecordResultForm'
import { useSeason } from '../context/SeasonContext'
import { useMatches } from '../hooks/useMatches'
import { useStandings } from '../hooks/useStandings'
import { useTeamsWithPlayers } from '../hooks/useTeams'
import {
  useTournamentRealtime,
  type TournamentConnectionStatus,
} from '../hooks/useTournamentRealtime'
import {
  setLiveCourtCount,
  setMatchLiveStatus,
  setPlayerPresence,
} from '../lib/api'
import { rankAvailableMatches } from '../lib/matchRecommendation'
import { blockedDuelGameIds } from '../lib/duelFixtureGames'
import { buildTournamentView, shouldReleaseQueuedMatch } from '../lib/tournamentMode'
import type { MatchLiveStatus, MatchWithTeams } from '../types'
import { useAuth } from '../context/AuthContext'
import { useLeague } from '../context/LeagueContext'

const actionClass =
  'inline-flex min-h-10 flex-1 items-center justify-center rounded-xl px-3 py-2 text-xs font-bold transition-colors disabled:opacity-50 sm:flex-none'

export function LiveTournamentPage() {
  const confirm = useConfirm()
  const { t } = useTranslation()
  const { isAdmin } = useAuth()
  const { league, leaguePath } = useLeague()
  const queryClient = useQueryClient()
  const { selectedSeason, isSelectedSeasonActive, isLoading: seasonLoading } = useSeason()
  const matchesQuery = useMatches()
  const standingsQuery = useStandings()
  const teamsQuery = useTeamsWithPlayers()
  const [lastWinnerTeamId, setLastWinnerTeamId] = useState<string | null>(null)

  const connection = useTournamentRealtime(selectedSeason?.id)

  const tournament = useMemo(
    () => buildTournamentView(matchesQuery.data ?? []),
    [matchesQuery.data],
  )
  const lastWinner = standingsQuery.standings.find(
    (standing) => standing.team.id === lastWinnerTeamId,
  )
  const remainingCount = tournament.totalCount - tournament.completedCount
  const courtCount = selectedSeason?.live_court_count ?? 1
  const canManage = isAdmin && league.status === 'active' && isSelectedSeasonActive
  const attendancePlayers = teamsQuery.data?.flatMap((team) => team.players) ?? []
  const presentCount = attendancePlayers.filter((player) => player.is_present === true).length
  const gamesPerFixture = selectedSeason?.duel_draft_plan?.settings.gamesPerFixture
  const rankedMatches = useMemo(
    () => rankAvailableMatches(matchesQuery.data ?? [], standingsQuery.standings, gamesPerFixture),
    [matchesQuery.data, standingsQuery.standings, gamesPerFixture],
  )
  const blockedGames = useMemo(() => blockedDuelGameIds(matchesQuery.data ?? [], gamesPerFixture), [matchesQuery.data, gamesPerFixture])
  const waitingForPlayers = tournament.waiting.filter(match => !blockedGames.has(match.id))
  const upNextMatch = tournament.upNext ?? rankedMatches[0] ?? null
  const availableMatches = rankedMatches.filter((match) => match.id !== upNextMatch?.id)

  const queueMutation = useMutation({
    mutationFn: async ({ matchId, liveStatus }: { matchId: string; liveStatus: MatchLiveStatus }) => {
      const selected = matchesQuery.data?.find((match) => match.id === matchId)
      const queued = matchesQuery.data?.find(
        (match) => match.status === 'scheduled' && match.live_status === 'up_next',
      )
      if (
        liveStatus === 'playing' && selected && queued &&
        shouldReleaseQueuedMatch(selected, queued, courtCount, tournament.playing)
      ) {
        // Starting a different match invalidates a single-court queue. On
        // multiple courts, release a queued match only if its teams are taken.
        await setMatchLiveStatus(queued.id, 'available')
      }
      await setMatchLiveStatus(matchId, liveStatus)
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ['matches', selectedSeason?.id] }),
  })

  const presenceMutation = useMutation({
    mutationFn: ({ playerId, isPresent }: { playerId: string; isPresent: boolean }) =>
      setPlayerPresence(playerId, isPresent),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['teams-with-players', selectedSeason?.id] }),
        queryClient.invalidateQueries({ queryKey: ['matches', selectedSeason?.id] }),
      ]),
  })

  const courtCountMutation = useMutation({
    mutationFn: (count: number) => setLiveCourtCount(selectedSeason!.id, count),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['seasons'] }),
  })

  if (seasonLoading || matchesQuery.isLoading || standingsQuery.isLoading || teamsQuery.isLoading) {
    return <LoadingState />
  }

  const error = matchesQuery.error ?? standingsQuery.error ?? teamsQuery.error
  if (error) return <ErrorState message={(error as Error).message} />
  const actionError =
    queueMutation.error ?? presenceMutation.error ?? courtCountMutation.error

  function moveMatch(match: MatchWithTeams, liveStatus: MatchLiveStatus) {
    queueMutation.reset()
    queueMutation.mutate({ matchId: match.id, liveStatus })
  }

  async function returnPlayingMatch(match: MatchWithTeams) {
    if (
      !await confirm(
        t('live.confirmReturnToAvailable', {
          home: match.home_team.name,
          away: match.away_team.name,
        }),
      )
    ) {
      return
    }
    moveMatch(match, 'available')
  }

  function handleSaved(result: SavedMatchResult) {
    setLastWinnerTeamId(result.winnerTeamId)
  }

  function queueActions(match: MatchWithTeams) {
    return (
      <>
        <button
          type="button"
          disabled={queueMutation.isPending || courtCountMutation.isPending || tournament.playing.length >= courtCount}
          onClick={() => moveMatch(match, 'playing')}
          className={`${actionClass} bg-green-600 text-white hover:bg-green-700`}
        >
          {t('live.playNow')}
        </button>
        <button
          type="button"
          disabled={queueMutation.isPending || courtCountMutation.isPending}
          onClick={() => moveMatch(match, 'up_next')}
          className={`${actionClass} bg-amber-100 text-amber-900 hover:bg-amber-200`}
        >
          {t('live.setUpNext')}
        </button>
      </>
    )
  }

  function upNextActions(match: MatchWithTeams) {
    return (
      <>
        <button type="button" disabled={queueMutation.isPending || courtCountMutation.isPending || tournament.playing.length >= courtCount} onClick={() => moveMatch(match, 'playing')} className={`${actionClass} bg-green-600 text-white hover:bg-green-700`}>
          {t('live.playNow')}
        </button>
      </>
    )
  }

  return (
    <div>
      <SetupBanner />
      <ArchivedSeasonBanner />

      {connection.status !== 'connected' ? (
        <div
          className={`mb-5 rounded-2xl border px-4 py-3 text-sm ${
            connection.status === 'offline'
              ? 'border-red-200 bg-red-50 text-red-900'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
          role="status"
          aria-live="polite"
        >
          <p className="font-bold">{t(`live.connection.${connection.status}`)}</p>
          <p className="mt-0.5">
            {t(
              connection.status === 'offline'
                ? 'live.connection.offlineMessage'
                : 'live.connection.reconnectingMessage',
            )}
          </p>
        </div>
      ) : null}

      <section className="relative mb-5 overflow-hidden rounded-3xl bg-gradient-to-br from-green-950 via-green-800 to-emerald-600 px-5 py-6 text-white shadow-lg sm:px-7 sm:py-8">
        <div className="absolute -right-12 -top-16 h-44 w-44 rounded-full bg-lime-300/20 blur-2xl" />
        <div className="relative">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-red-500 px-3 py-1 text-xs font-black tracking-wider shadow-sm">
              <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
              {t('live.badge')}
            </span>
            {selectedSeason ? <span className="text-sm font-medium text-green-100">{selectedSeason.name}</span> : null}
            <ConnectionBadge
              status={connection.status}
              lastSyncedAt={connection.lastSyncedAt}
            />
          </div>
          <h1 className="mt-4 text-2xl font-black tracking-tight sm:text-3xl">{t('live.title')}</h1>
          <p className="mt-1 max-w-xl text-sm text-green-100 sm:text-base">{t('live.flexibleCourtSubtitle')}</p>

          <div className="mt-6 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
            <div>
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-green-50">
                <span>{t('live.progress')}</span>
                <span>{t('live.completedOf', { completed: tournament.completedCount, total: tournament.totalCount })}</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-white/20">
                <div className="h-full rounded-full bg-lime-300 transition-[width] duration-500" style={{ width: `${tournament.progressPercent}%` }} />
              </div>
            </div>
            <div className="rounded-2xl bg-white/10 px-5 py-3 text-center backdrop-blur-sm">
              <p className="text-xs uppercase tracking-wide text-green-100">{t('live.matchesRemaining')}</p>
              <p className="mt-0.5 text-lg font-black">{t('live.remaining', { count: remainingCount })}</p>
            </div>
          </div>
        </div>
      </section>

      <LeagueTeamDuelScoreboard />

      {lastWinner ? (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-lime-300 bg-lime-50 px-4 py-3 text-lime-950 shadow-sm" role="status">
          <span className="mt-0.5 text-xl" aria-hidden="true">↗</span>
          <div>
            <p className="text-sm font-bold">{t('live.standingsUpdated')}</p>
            <p className="mt-0.5 text-sm">{t('live.teamUpdate', { team: lastWinner.team.name, rank: lastWinner.rank, wins: lastWinner.wins, points: lastWinner.points })}</p>
          </div>
        </div>
      ) : null}

      {actionError ? (
        <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
          <p className="font-semibold">{t('error.title')}</p>
          <p className="mt-1">{(actionError as Error).message}</p>
        </div>
      ) : null}

      {selectedSeason && canManage ? (
        <section className="mb-6 flex flex-col gap-3 rounded-2xl border border-green-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-black text-green-950">{t('live.numberOfCourts')}</h2>
            <p className="mt-0.5 text-xs text-gray-600">{t('live.courtCountHint')}</p>
          </div>
          <Select
            value={courtCount}
            disabled={courtCountMutation.isPending}
            onValueChange={(value) => courtCountMutation.mutate(Number(value))}
            aria-label={t('live.numberOfCourts')}
            className="min-h-11 rounded-xl border border-green-300 bg-green-50 px-4 py-2 text-sm font-bold text-green-900"
          >
            {[1, 2, 3, 4].map((count) => (
              <option key={count} value={count}>{t('live.courtCount', { count })}</option>
            ))}
          </Select>
        </section>
      ) : null}

      {tournament.totalCount === 0 ? (
        <section className="rounded-2xl border border-dashed border-green-300 bg-white p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-100 text-2xl">🏓</div>
          <h2 className="mt-4 text-lg font-bold text-green-950">{t('live.noMatchesTitle')}</h2>
          <p className="mt-1 text-sm text-gray-600">{t('live.noMatchesBody')}</p>
          {canManage ? <Link to={leaguePath('/matches')} className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-green-600 px-5 py-2 text-sm font-bold text-white hover:bg-green-700">{t('live.createSchedule')}</Link> : null}
        </section>
      ) : tournament.isComplete ? (
        <section className="mb-5 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 to-yellow-50 p-5 text-center shadow-sm">
          <div className="text-4xl" aria-hidden="true">🏆</div>
          <h2 className="mt-2 text-xl font-black text-amber-950">{t('live.tournamentComplete')}</h2>
          {selectedSeason ? <Link to={leaguePath(`/seasons/${selectedSeason.id}/recap`)} className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-amber-950 hover:bg-amber-400">{t('live.viewRecap')}</Link> : null}
        </section>
      ) : null}

      {tournament.totalCount > 0 && !tournament.isComplete ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="min-w-0 space-y-7">
            <section>
              <h2 className="mb-3 text-xl font-black text-green-950">{t('live.playingNow')}</h2>
              <div className="grid gap-4 xl:grid-cols-2">
                {Array.from({ length: courtCount }, (_, index) => index + 1).map((courtNumber) => {
                  const playingMatch = tournament.playing.find(
                    (match) => match.live_court_number === courtNumber,
                  )
                  return playingMatch ? (
                    <LiveMatchCard
                      key={playingMatch.id}
                      match={playingMatch}
                      label={t('live.court', { number: courtNumber })}
                      tone="playing"
                      actions={
                        canManage ? (
                          <button
                            type="button"
                            disabled={queueMutation.isPending}
                            onClick={() => returnPlayingMatch(playingMatch)}
                            className={`${actionClass} border border-green-200 bg-white text-green-800 hover:bg-green-50`}
                          >
                            {t('live.returnToAvailable')}
                          </button>
                        ) : null
                      }
                      showResultForm={canManage}
                      onSaved={handleSaved}
                    />
                  ) : (
                    <div key={courtNumber} className="rounded-2xl border-2 border-dashed border-green-300 bg-green-50 p-6 text-center">
                      <p className="text-xs font-bold uppercase tracking-wider text-green-700">{t('live.court', { number: courtNumber })}</p>
                      <p className="mt-1 font-bold text-green-950">{t('live.courtEmpty')}</p>
                      <p className="mt-1 text-sm text-green-700">{t('live.chooseAvailable')}</p>
                    </div>
                  )
                })}
              </div>
            </section>

            {teamsQuery.data && teamsQuery.data.length > 0 ? (
              <details id="live-attendance" className="group rounded-2xl border border-green-200 bg-white p-4 shadow-sm sm:p-5">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600 [&::-webkit-details-marker]:hidden">
                  <span>
                    <span className="block text-base font-black text-green-950">{t('live.playerAttendance')}</span>
                    <span className="mt-1 block text-xs text-gray-600">{t('live.attendanceCount', { present: presentCount, total: attendancePlayers.length })}</span>
                  </span>
                  <span aria-hidden="true" className="text-green-800 transition-transform group-open:rotate-180">⌄</span>
                </summary>
                <p className="mb-4 mt-3 text-sm text-gray-600">{t('live.attendanceHint')}</p>
                <div className={`grid gap-3 sm:grid-cols-2 ${selectedSeason?.format === 'team_duel' ? '' : 'lg:grid-cols-3'}`}>
                  {teamsQuery.data.map((team) => (
                    <div key={team.id} className="rounded-xl border border-gray-200 p-3">
                      <div className="mb-2 flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: team.color }} />
                        <p className="truncate text-xs font-bold uppercase tracking-wide text-gray-600">{team.name}</p>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {[...team.players].sort((a, b) => (a.duel_rank ?? 0) - (b.duel_rank ?? 0)).map((player) => {
                          const isPresent = player.is_present === true
                          const isThisPending =
                            presenceMutation.isPending &&
                            presenceMutation.variables?.playerId === player.id
                          return (
                            <button
                              key={player.id}
                              type="button"
                              disabled={!canManage || presenceMutation.isPending}
                              onClick={() => presenceMutation.mutate({ playerId: player.id, isPresent: !isPresent })}
                              className={`min-h-11 rounded-xl border px-2 py-2 text-left text-xs font-bold transition-colors disabled:opacity-50 ${
                                isPresent
                                  ? 'border-green-300 bg-green-50 text-green-900 hover:bg-green-100'
                                  : 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100'
                              }`}
                              aria-pressed={isPresent}
                            >
                              <span className="block truncate">{player.duel_rank ? `#${player.duel_rank} ` : ''}{player.name}</span>
                              <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-wide opacity-75">
                                {isThisPending ? t('common.loading') : isPresent ? t('live.present') : t('live.notPresent')}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </details>
            ) : null}

            <section>
              <h2 className="mb-3 text-lg font-black text-green-950">{t('live.upNext')}</h2>
              {upNextMatch ? (
                <LiveMatchCard
                  match={upNextMatch}
                  label={t(tournament.upNext ? 'live.queuedNext' : 'live.autoSelected')}
                  tone="next"
                  actions={canManage ? upNextActions(upNextMatch) : null}
                  allowPlayerReplacement={canManage}
                />
              ) : (
                <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{t('live.noUpNext')}</p>
              )}
            </section>

            <section>
              <div className="mb-3 flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-green-700">{t('live.anyRound')}</p>
                  <h2 className="text-lg font-black text-green-950">{t('live.availableMatches')}</h2>
                </div>
                <span className="text-xs font-semibold text-gray-500">{t('live.matchCount', { count: availableMatches.length })}</span>
              </div>
              <div className="space-y-3">
                {availableMatches.map((match) => (
                  <LiveMatchCard key={match.id} match={match} label={t('live.ready')} actions={canManage ? queueActions(match) : null} allowPlayerReplacement={canManage} />
                ))}
              </div>
            </section>

            {selectedSeason?.format === 'team_duel' && waitingForPlayers.length > 0 && (
              <section aria-labelledby="live-waiting-players">
                <h2 id="live-waiting-players" className="mb-3 text-lg font-black text-green-950">{t('live.waitingForPlayers')}</h2>
                <div className="space-y-3">
                  {waitingForPlayers.map((match) => {
                    const missing = [...(match.home_team.players ?? []), ...(match.away_team.players ?? [])]
                      .filter((player) => !player.is_present).map((player) => player.name)
                    return <LiveMatchCard
                      key={match.id}
                      match={match}
                      label={t('live.waitingForNames', { names: missing.join(', ') })}
                      tone="waiting"
                      allowPlayerReplacement={canManage}
                    />
                  })}
                </div>
              </section>
            )}

          </div>

          <aside className="self-start rounded-2xl border border-green-200 bg-white p-4 shadow-sm lg:sticky lg:top-24">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-green-700">{t('live.liveStandings')}</p>
                <h2 className="text-lg font-black text-green-950">{t('standings.title')}</h2>
              </div>
              <ConnectionBadge
                status={connection.status}
                lastSyncedAt={connection.lastSyncedAt}
              />
            </div>
            <ol className="divide-y divide-gray-100">
              {standingsQuery.standings.map((standing) => (
                <li key={standing.team.id} className="flex items-center gap-3 py-3">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-black ${standing.rank <= 3 ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>{standing.rank}</span>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-gray-900">{standing.team.name}</p><p className="text-xs text-gray-500">{t('standings.record', { wins: standing.wins, losses: standing.losses })}</p></div>
                  <span className="text-sm font-black text-green-800">{standing.points}</span>
                </li>
              ))}
            </ol>
            <Link to={leaguePath('/standings')} className="mt-3 flex min-h-11 items-center justify-center rounded-xl bg-green-50 text-sm font-bold text-green-800 hover:bg-green-100">{t('common.viewAll')}</Link>
          </aside>
        </div>
      ) : null}
    </div>
  )
}

function ConnectionBadge({
  status,
  lastSyncedAt,
}: {
  status: TournamentConnectionStatus
  lastSyncedAt: Date | null
}) {
  const { t, i18n } = useTranslation()
  const styles = {
    connected: 'bg-green-50 text-green-800',
    connecting: 'bg-amber-50 text-amber-800',
    reconnecting: 'bg-amber-50 text-amber-800',
    offline: 'bg-red-50 text-red-800',
  }
  const dotStyles = {
    connected: 'bg-green-500',
    connecting: 'animate-pulse bg-amber-500',
    reconnecting: 'animate-pulse bg-amber-500',
    offline: 'bg-red-500',
  }
  const time = lastSyncedAt?.toLocaleTimeString(i18n.language, {
    hour: '2-digit',
    minute: '2-digit',
  })

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${styles[status]}`}
      title={time ? t('live.connection.updatedAt', { time }) : undefined}
    >
      <span className={`h-2 w-2 rounded-full ${dotStyles[status]}`} />
      {t(`live.connection.${status}`)}
      {status === 'connected' && time ? (
        <span className="hidden font-normal opacity-75 sm:inline">· {time}</span>
      ) : null}
    </span>
  )
}
