import { Select } from '../components/Select'
import { useConfirm } from '../lib/confirmation'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ArchivedSeasonBanner } from '../components/ArchivedSeasonBanner'
import { LiveMatchCard } from '../components/LiveMatchCard'
import { MixerStandings } from '../components/MixerStandings'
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
  const mixer = selectedSeason?.format === 'mixer'
  const attendanceGroups = mixer
    ? [{ id: 'roster', name: '', color: '', players: attendancePlayers }]
    : teamsQuery.data ?? []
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
          className={`${actionClass} bg-emerald-600 text-white hover:bg-emerald-500`}
        >
          {t('live.playNow')}
        </button>
        <button
          type="button"
          disabled={queueMutation.isPending || courtCountMutation.isPending}
          onClick={() => moveMatch(match, 'up_next')}
          className={`${actionClass} border border-amber-400/35 bg-amber-950/55 text-amber-200 hover:bg-amber-900/60`}
        >
          {t('live.setUpNext')}
        </button>
      </>
    )
  }

  function upNextActions(match: MatchWithTeams) {
    return (
      <>
        <button type="button" disabled={queueMutation.isPending || courtCountMutation.isPending || tournament.playing.length >= courtCount} onClick={() => moveMatch(match, 'playing')} className={`${actionClass} bg-emerald-600 text-white hover:bg-emerald-500`}>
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
              ? 'border-rose-500/40 bg-rose-950/45 text-rose-200'
              : 'border-amber-400/35 bg-amber-950/45 text-amber-200'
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

      <section className="relative mb-5 overflow-hidden rounded-3xl border border-emerald-400/25 bg-gradient-to-br from-[#081322] via-[#0a1d1c] to-[#08101c] px-5 py-6 text-white shadow-2xl sm:px-7 sm:py-8">
        <div className="absolute -right-12 -top-16 h-48 w-48 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="relative">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-3 py-1 text-xs font-black tracking-wider text-white shadow-sm shadow-rose-950/50">
              <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
              {t('live.badge')}
            </span>
            {selectedSeason ? <span className="text-sm font-medium text-emerald-200/90">{selectedSeason.name}</span> : null}
            <ConnectionBadge
              status={connection.status}
              lastSyncedAt={connection.lastSyncedAt}
            />
          </div>
          <h1 className="mt-4 text-2xl font-black tracking-tight text-white sm:text-3xl">{t('live.title')}</h1>
          <p className="mt-1 max-w-xl text-sm text-slate-300 sm:text-base">{t('live.flexibleCourtSubtitle')}</p>

          <div className="mt-6 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
            <div>
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>{t('live.progress')}</span>
                <span>{t('live.completedOf', { completed: tournament.completedCount, total: tournament.totalCount })}</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-slate-800/90">
                <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300 transition-[width] duration-500" style={{ width: `${tournament.progressPercent}%` }} />
              </div>
            </div>
            <div className="rounded-2xl border border-slate-700/70 bg-slate-900/70 px-5 py-3 text-center backdrop-blur-sm">
              <p className="text-xs uppercase tracking-wide text-slate-400">{t('live.matchesRemaining')}</p>
              <p className="mt-0.5 text-lg font-black text-white">{t('live.remaining', { count: remainingCount })}</p>
            </div>
          </div>
        </div>
      </section>

      <LeagueTeamDuelScoreboard />

      {lastWinner ? (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-emerald-400/35 bg-emerald-950/45 px-4 py-3 text-emerald-100 shadow-sm" role="status">
          <span className="mt-0.5 text-xl text-emerald-300" aria-hidden="true">↗</span>
          <div>
            <p className="text-sm font-bold text-white">{t('live.standingsUpdated')}</p>
            <p className="mt-0.5 text-sm text-emerald-200/90">{t('live.teamUpdate', { team: lastWinner.team.name, rank: lastWinner.rank, wins: lastWinner.wins, points: lastWinner.points })}</p>
          </div>
        </div>
      ) : null}

      {actionError ? (
        <div className="mb-5 rounded-xl border border-rose-500/40 bg-rose-950/45 px-4 py-3 text-sm text-rose-200" role="alert">
          <p className="font-semibold">{t('error.title')}</p>
          <p className="mt-1">{(actionError as Error).message}</p>
        </div>
      ) : null}

      {selectedSeason && canManage ? (
        <section className="mb-6 flex flex-col gap-3 rounded-2xl border border-slate-700/80 bg-[#0b111e] p-4 shadow-md sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-black text-white">{t('live.numberOfCourts')}</h2>
            <p className="mt-0.5 text-xs text-slate-400">{t('live.courtCountHint')}</p>
          </div>
          <Select
            value={courtCount}
            disabled={courtCountMutation.isPending}
            onValueChange={(value) => courtCountMutation.mutate(Number(value))}
            aria-label={t('live.numberOfCourts')}
            className="min-h-11 rounded-xl border border-slate-700 bg-[#070a12] px-4 py-2 text-sm font-bold text-slate-100"
          >
            {[1, 2, 3, 4].map((count) => (
              <option key={count} value={count}>{t('live.courtCount', { count })}</option>
            ))}
          </Select>
        </section>
      ) : null}

      {tournament.totalCount === 0 ? (
        <section className="rounded-2xl border border-dashed border-slate-700 bg-[#0b111e] p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-950/50 text-2xl">🏓</div>
          <h2 className="mt-4 text-lg font-bold text-white">{t('live.noMatchesTitle')}</h2>
          <p className="mt-1 text-sm text-slate-400">{t('live.noMatchesBody')}</p>
          {canManage ? <Link to={leaguePath(mixer ? '/setup' : '/matches')} className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-500">{t('live.createSchedule')}</Link> : null}
        </section>
      ) : tournament.isComplete ? (
        <section className="mb-5 rounded-2xl border border-amber-400/40 bg-gradient-to-r from-amber-950/50 via-[#1b1608] to-amber-950/40 p-5 text-center shadow-lg">
          <div className="text-4xl" aria-hidden="true">🏆</div>
          <h2 className="mt-2 text-xl font-black text-amber-200">{t('live.tournamentComplete')}</h2>
          {selectedSeason ? <Link to={leaguePath(`/seasons/${selectedSeason.id}/recap`)} className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400">{t('live.viewRecap')}</Link> : null}
        </section>
      ) : null}

      {tournament.totalCount > 0 && !tournament.isComplete ? (
        <div className={`grid gap-6 ${selectedSeason?.format === 'team_duel' ? '' : 'lg:grid-cols-[minmax(0,1fr)_19rem]'}`}>
          <div className="min-w-0 space-y-7">
            <section>
              <h2 className="mb-3 text-xl font-black text-white">{t('live.playingNow')}</h2>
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
                            className={`${actionClass} border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white`}
                          >
                            {t('live.returnToAvailable')}
                          </button>
                        ) : null
                      }
                      showResultForm={canManage}
                      onSaved={handleSaved}
                    />
                  ) : (
                    <div key={courtNumber} className="rounded-2xl border-2 border-dashed border-slate-700/80 bg-[#0b111e]/70 p-6 text-center">
                      <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">{t('live.court', { number: courtNumber })}</p>
                      <p className="mt-1 font-bold text-white">{t('live.courtEmpty')}</p>
                      <p className="mt-1 text-sm text-slate-400">{t('live.chooseAvailable')}</p>
                    </div>
                  )
                })}
              </div>
            </section>

            {teamsQuery.data && teamsQuery.data.length > 0 ? (
              <details id="live-attendance" className="group rounded-2xl border border-slate-700/80 bg-[#0b111e] p-4 shadow-md sm:p-5">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 [&::-webkit-details-marker]:hidden">
                  <span>
                    <span className="block text-base font-black text-white">{t('live.playerAttendance')}</span>
                    <span className="mt-1 block text-xs text-slate-400">{t('live.attendanceCount', { present: presentCount, total: attendancePlayers.length })}</span>
                  </span>
                  <span aria-hidden="true" className="text-emerald-300 transition-transform group-open:rotate-180">⌄</span>
                </summary>
                <p className="mb-4 mt-3 text-sm text-slate-400">{t('live.attendanceHint')}</p>
                <div className={`grid gap-3 sm:grid-cols-2 ${selectedSeason?.format === 'team_duel' ? '' : 'lg:grid-cols-3'}`}>
                  {attendanceGroups.map((team) => (
                    <div key={team.id} className={`rounded-xl border border-slate-800 bg-[#070a12]/80 p-3 ${mixer ? 'sm:col-span-full' : ''}`}>
                      {!mixer && <div className="mb-2 flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full ring-1 ring-white/25" style={{ backgroundColor: team.color }} />
                        <p className="truncate text-xs font-bold uppercase tracking-wide text-slate-300">{team.name}</p>
                      </div>}
                      <div className={mixer ? 'grid grid-cols-2 gap-2 sm:grid-cols-4' : 'grid grid-cols-2 gap-2'}>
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
                                  ? 'border-emerald-400/40 bg-emerald-950/50 text-emerald-200 hover:bg-emerald-900/50'
                                  : 'border-rose-500/35 bg-rose-950/40 text-rose-200 hover:bg-rose-900/45'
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
              <h2 className="mb-3 text-lg font-black text-white">{t('live.upNext')}</h2>
              {upNextMatch ? (
                <LiveMatchCard
                  match={upNextMatch}
                  label={t(tournament.upNext ? 'live.queuedNext' : 'live.autoSelected')}
                  tone="next"
                  actions={canManage ? upNextActions(upNextMatch) : null}
                  allowPlayerReplacement={canManage}
                />
              ) : (
                <p className="rounded-xl border border-amber-400/30 bg-amber-950/40 px-4 py-3 text-sm text-amber-200">{t('live.noUpNext')}</p>
              )}
            </section>

            <section>
              <div className="mb-3 flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-300/90">{t('live.anyRound')}</p>
                  <h2 className="text-lg font-black text-white">{t('live.availableMatches')}</h2>
                </div>
                <span className="text-xs font-semibold text-slate-400">{t('live.matchCount', { count: availableMatches.length })}</span>
              </div>
              <div className="space-y-3">
                {availableMatches.map((match) => (
                  <LiveMatchCard key={match.id} match={match} label={t('live.ready')} actions={canManage ? queueActions(match) : null} allowPlayerReplacement={canManage} />
                ))}
              </div>
            </section>

            {(mixer || selectedSeason?.format === 'team_duel') && waitingForPlayers.length > 0 && (
              <section aria-labelledby="live-waiting-players">
                <h2 id="live-waiting-players" className="mb-3 text-lg font-black text-white">{t('live.waitingForPlayers')}</h2>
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

          {selectedSeason?.format !== 'team_duel' ? (
            <aside className="self-start rounded-2xl border border-slate-700/80 bg-[#0b111e] p-4 shadow-md lg:sticky lg:top-24">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-300/90">{t('live.liveStandings')}</p>
                  <h2 className="text-lg font-black text-white">{t('standings.title')}</h2>
                </div>
                <ConnectionBadge
                  status={connection.status}
                  lastSyncedAt={connection.lastSyncedAt}
                />
              </div>
              {mixer ? <MixerStandings rows={standingsQuery.mixerStandings} /> : <ol className="divide-y divide-slate-800/80">
                {standingsQuery.standings.map((standing) => (
                  <li key={standing.team.id} className="flex items-center gap-3 py-3">
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-black ${standing.rank <= 3 ? 'border border-emerald-400/35 bg-emerald-950/50 text-emerald-300' : 'bg-slate-800 text-slate-300'}`}>{standing.rank}</span>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-slate-100">{standing.team.name}</p><p className="text-xs text-slate-400">{t('standings.record', { wins: standing.wins, losses: standing.losses })}</p></div>
                    <span className="text-sm font-black text-emerald-300">{standing.points}</span>
                  </li>
                ))}
              </ol>}
              <Link to={leaguePath('/standings')} className="mt-3 flex min-h-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-sm font-bold text-emerald-300 transition-colors hover:bg-slate-800 hover:text-emerald-200">{t('common.viewAll')}</Link>
            </aside>
          ) : null}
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
    connected: 'border border-emerald-400/35 bg-emerald-950/60 text-emerald-200',
    connecting: 'border border-amber-400/35 bg-amber-950/60 text-amber-200',
    reconnecting: 'border border-amber-400/35 bg-amber-950/60 text-amber-200',
    offline: 'border border-rose-500/40 bg-rose-950/60 text-rose-200',
  }
  const dotStyles = {
    connected: 'bg-emerald-400',
    connecting: 'animate-pulse bg-amber-400',
    reconnecting: 'animate-pulse bg-amber-400',
    offline: 'bg-rose-400',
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
