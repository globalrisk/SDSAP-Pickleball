import { Select } from '../components/Select'
import { useConfirm } from '../lib/confirmation'
import { useId, useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ArchivedSeasonBanner } from '../components/ArchivedSeasonBanner'
import { LiveMatchCard } from '../components/LiveMatchCard'
import { MixerStandings } from '../components/MixerStandings'
import { LeagueTeamDuelScoreboard } from '../components/LeagueTeamDuelScoreboard'
import { ErrorState, LoadingState, PageHeader, SetupBanner } from '../components/Layout'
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
import { mixerRecommendations, rankAvailableMatches } from '../lib/matchRecommendation'
import { blockedDuelGameIds } from '../lib/duelFixtureGames'
import { buildTournamentView, shouldReleaseQueuedMatch } from '../lib/tournamentMode'
import type { MatchLiveStatus, MatchWithTeams } from '../types'
import { useAuth } from '../context/AuthContext'
import { useLeague } from '../context/LeagueContext'
import { Button, ButtonLink, Card, EmptyPanel, NoticeBanner, StatusBadge } from '../components/ui'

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
  const suggestions = useMemo(() => mixer ? mixerRecommendations(tournament, courtCount) : [],
    [mixer, tournament, courtCount])
  const openCourts = Array.from({ length: courtCount }, (_, i) => i + 1)
    .filter(number => !tournament.playing.some(match => match.live_court_number === number))
  const upNextMatch = mixer && openCourts.length ? null : tournament.upNext ?? rankedMatches[0] ?? null
  const availableMatches = rankedMatches.filter(match => match.id !== upNextMatch?.id && !suggestions.includes(match))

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
        <Button
          type="button"
          variant="primary"
          size="lg"
          disabled={queueMutation.isPending || courtCountMutation.isPending || tournament.playing.length >= courtCount}
          onClick={() => moveMatch(match, 'playing')}
          className="flex-1 sm:flex-none"
        >
          {t('live.playNow')}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={queueMutation.isPending || courtCountMutation.isPending}
          onClick={() => moveMatch(match, 'up_next')}
          className="flex-1 sm:flex-none"
        >
          {t('live.setUpNext')}
        </Button>
      </>
    )
  }

  function upNextActions(match: MatchWithTeams) {
    return (
      <Button
        type="button"
        variant="primary"
        size="lg"
        disabled={queueMutation.isPending || courtCountMutation.isPending || tournament.playing.length >= courtCount}
        onClick={() => moveMatch(match, 'playing')}
        className="w-full sm:w-auto"
      >
        {t('live.playNow')}
      </Button>
    )
  }

  return (
    <div>
      <SetupBanner />
      <ArchivedSeasonBanner />

      {connection.status !== 'connected' ? (
        <NoticeBanner
          tone={connection.status === 'offline' ? 'danger' : 'warning'}
          title={t(`live.connection.${connection.status}`)}
          className="mb-5"
        >
          {t(
            connection.status === 'offline'
              ? 'live.connection.offlineMessage'
              : 'live.connection.reconnectingMessage',
          )}
        </NoticeBanner>
      ) : null}

      <PageHeader title={t('live.title')} />
      <Card as="section" className="mb-6">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone="danger" pulse>
            {t('live.badge')}
          </StatusBadge>
          {selectedSeason ? <span className="text-sm font-semibold text-[#B6C2D4]">{selectedSeason.name}</span> : null}
          <ConnectionBadge
            status={connection.status}
            lastSyncedAt={connection.lastSyncedAt}
          />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#F8FAFC]">
              <span>{t('live.progress')}</span>
              <span className="tabular-nums">{t('live.completedOf', { completed: tournament.completedCount, total: tournament.totalCount })}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[#080D16] ring-1 ring-[#2B3D58]">
              <div className="h-full rounded-full bg-[#34D399] transition-[width] duration-500" style={{ width: `${tournament.progressPercent}%` }} />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 sm:flex-col sm:gap-0">
            <p className="text-xs font-semibold text-[#B6C2D4]">{t('live.matchesRemaining')}</p>
            <p className="text-base font-semibold text-[#F8FAFC] tabular-nums">{remainingCount}</p>
          </div>
        </div>
      </Card>

      <LeagueTeamDuelScoreboard />

      {lastWinner ? (
        <NoticeBanner tone="success" title={t('live.standingsUpdated')} className="mb-5">
          {t('live.teamUpdate', { team: lastWinner.team.name, rank: lastWinner.rank, wins: lastWinner.wins, points: lastWinner.points })}
        </NoticeBanner>
      ) : null}

      {actionError ? (
        <div className="mb-5">
          <ErrorState message={(actionError as Error).message} />
        </div>
      ) : null}

      {selectedSeason && canManage ? (
        <Card as="section" className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="ds-card-title text-[#F8FAFC]">{t('live.numberOfCourts')}</h2>
          <Select
            value={courtCount}
            disabled={courtCountMutation.isPending}
            onValueChange={(value) => courtCountMutation.mutate(Number(value))}
            aria-label={t('live.numberOfCourts')}
            className="min-h-11 sm:w-44"
          >
            {[1, 2, 3, 4].map((count) => (
              <option key={count} value={count}>{t('live.courtCount', { count })}</option>
            ))}
          </Select>
        </Card>
      ) : null}

      {tournament.totalCount === 0 ? (
        <EmptyPanel
          title={t('live.noMatchesTitle')}
          description={t('live.noMatchesBody')}
          action={canManage ? <ButtonLink to={leaguePath(mixer ? '/setup' : '/matches')} variant="primary" size="lg">{t('live.createSchedule')}</ButtonLink> : undefined}
        />
      ) : tournament.isComplete ? (
        <Card as="section" tone="warning" className="mb-6 text-center">
          <div className="text-4xl" aria-hidden="true">🏆</div>
          <h2 className="ds-section-title mt-2 text-amber-100">{t('live.tournamentComplete')}</h2>
        </Card>
      ) : null}

      {tournament.totalCount > 0 && !tournament.isComplete ? (
        <div className={`grid gap-6 ${selectedSeason?.format === 'team_duel' ? '' : 'lg:grid-cols-[minmax(0,1fr)_19rem]'}`}>
          <div className="min-w-0 space-y-6">
            <section>
              <h2 className="ds-section-title mb-3 text-[#F8FAFC]">{t(mixer ? 'mixer.courtList' : 'live.playingNow')}</h2>
              <div className="grid gap-4 xl:grid-cols-2">
                {Array.from({ length: courtCount }, (_, index) => index + 1).map((courtNumber) => {
                  const playingMatch = tournament.playing.find(
                    (match) => match.live_court_number === courtNumber,
                  )
                  const suggestion = suggestions[openCourts.indexOf(courtNumber)]
                  if (suggestion) {
                    const queued = suggestion.id === tournament.upNext?.id
                    return <LiveMatchCard key={suggestion.id} match={suggestion}
                      label={t(queued ? 'live.queuedNext' : 'mixer.ready')}
                      tone="next" allowPlayerReplacement={canManage}
                      actions={canManage ? (queued ? upNextActions(suggestion) : queueActions(suggestion)) : null} />
                  }
                  return playingMatch ? (
                    <LiveMatchCard
                      key={playingMatch.id}
                      match={playingMatch}
                      label={t('live.court', { number: courtNumber })}
                      tone="playing"
                      actions={
                        canManage ? (
                          <Button
                            type="button"
                            variant="secondary"
                            disabled={queueMutation.isPending}
                            onClick={() => returnPlayingMatch(playingMatch)}
                            className="w-full sm:w-auto"
                          >
                            {t('live.returnToAvailable')}
                          </Button>
                        ) : null
                      }
                      showResultForm={canManage}
                      onSaved={handleSaved}
                    />
                  ) : (
                    <div key={courtNumber} className="self-start rounded-xl border border-dashed border-[#64748B]/60 px-4 py-3">
                      <p className="text-sm font-medium text-[#B6C2D4]">
                        {t('live.court', { number: courtNumber })}
                        <span className="sr-only"> · {t('live.courtEmpty')}</span>
                      </p>
                    </div>
                  )
                })}
              </div>
            </section>

            {teamsQuery.data && teamsQuery.data.length > 0 ? (
              <details id="live-attendance" className="group rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-4 sm:p-5">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] [&::-webkit-details-marker]:hidden">
                  <span>
                    <span className="ds-card-title block text-[#F8FAFC]">{t('live.playerAttendance')}</span>
                    <span className="mt-1 block text-xs text-[#B6C2D4]">{t('live.attendanceCount', { present: presentCount, total: attendancePlayers.length })}</span>
                  </span>
                  <AttendanceArrow />
                </summary>
                <div className={`mt-3 grid gap-3 sm:grid-cols-2 ${selectedSeason?.format === 'team_duel' ? '' : 'lg:grid-cols-3'}`}>
                  {attendanceGroups.map((team) => (
                    <div key={team.id} className={`rounded-xl border border-[#2B3D58] bg-[#0B1422] p-3 ${mixer ? 'sm:col-span-full' : ''}`}>
                      {!mixer && <div className="mb-2 flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full ring-1 ring-white/25" style={{ backgroundColor: team.color }} />
                        <p className="truncate text-xs font-bold text-[#B6C2D4]">{team.name}</p>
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
                              className={`ds-interactive flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold disabled:opacity-50 ${
                                isPresent
                                  ? 'border-[#34D399]/60 bg-[#0B2320] text-[#A7F3D0] hover:bg-[#11332E]'
                                  : 'border-[#F87171]/50 bg-[#2C161D] text-[#FECACA] hover:bg-[#3B1D26]'
                              }`}
                              aria-pressed={isPresent}
                            >
                              <span
                                aria-hidden="true"
                                className={`size-2 shrink-0 rounded-full ${
                                  isThisPending
                                    ? 'animate-pulse bg-[#B6C2D4]'
                                    : isPresent
                                      ? 'bg-[#34D399] shadow-[0_0_6px_rgba(52,211,153,0.75)]'
                                      : 'bg-[#F87171]'
                                }`}
                              />
                              <span className="min-w-0 flex-1 truncate">{player.duel_rank ? `#${player.duel_rank} ` : ''}{player.name}</span>
                              <span className="sr-only">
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

            {(!mixer || !openCourts.length) && <section>
              <h2 className="ds-section-title mb-3 text-[#F8FAFC]">{t('live.upNext')}</h2>
              {upNextMatch ? (
                <LiveMatchCard
                  match={upNextMatch}
                  label={t(tournament.upNext ? 'live.queuedNext' : 'live.autoSelected')}
                  tone="next"
                  actions={canManage ? upNextActions(upNextMatch) : null}
                  allowPlayerReplacement={canManage}
                />
              ) : (
                <NoticeBanner tone="warning">{t('live.noUpNext')}</NoticeBanner>
              )}
            </section>}

            <section>
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 className="ds-section-title text-[#F8FAFC]">{t('live.availableMatches')}</h2>
                <span className="text-xs font-semibold text-[#B6C2D4]">{t('live.matchCount', { count: availableMatches.length })}</span>
              </div>
              <div className="space-y-3">
                {availableMatches.map((match) => (
                  <LiveMatchCard key={match.id} match={match} label={t('live.ready')} actions={canManage ? queueActions(match) : null} allowPlayerReplacement={canManage} />
                ))}
              </div>
            </section>

            {(mixer || selectedSeason?.format === 'team_duel') && waitingForPlayers.length > 0 && (
              <section aria-labelledby="live-waiting-players">
                <h2 id="live-waiting-players" className="ds-section-title mb-3 text-[#F8FAFC]">{t('live.waitingForPlayers')}</h2>
                <div className="space-y-3">
                  {waitingForPlayers.map((match) => (
                    <LiveMatchCard
                      key={match.id}
                      match={match}
                      tone="waiting"
                      allowPlayerReplacement={canManage}
                    />
                  ))}
                </div>
              </section>
            )}

          </div>

          {selectedSeason?.format !== 'team_duel' ? (
            <Card as="section" className="self-start lg:sticky lg:top-24">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="ds-section-title text-[#F8FAFC]">{t('standings.title')}</h2>
                <ConnectionBadge
                  status={connection.status}
                  lastSyncedAt={connection.lastSyncedAt}
                />
              </div>
              {mixer ? <MixerStandings rows={standingsQuery.mixerStandings} /> : <ol className="divide-y divide-[#2B3D58]">
                {standingsQuery.standings.map((standing) => (
                  <li key={standing.team.id} className="flex items-center gap-3 py-3">
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm font-black ${standing.rank <= 3 ? 'border border-[#34D399]/50 bg-[#0B2320] text-[#34D399]' : 'bg-[#19283D] text-[#B6C2D4]'}`}>{standing.rank}</span>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-[#F8FAFC]">{standing.team.name}</p><p className="text-xs text-[#B6C2D4]">{t('standings.record', { wins: standing.wins, losses: standing.losses })}</p></div>
                    <span className="text-sm font-black text-[#34D399] tabular-nums">{standing.points}</span>
                  </li>
                ))}
              </ol>}
              <ButtonLink to={leaguePath('/standings')} variant="secondary" fullWidth className="mt-4" trailingIcon={<span aria-hidden="true">→</span>}>{t('common.viewAll')}</ButtonLink>
            </Card>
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
  const tone =
    status === 'connected' ? 'success'
    : status === 'offline' ? 'danger'
    : 'warning'
  const time = lastSyncedAt?.toLocaleTimeString(i18n.language, {
    hour: '2-digit',
    minute: '2-digit',
  })

  return (
    <span title={time ? t('live.connection.updatedAt', { time }) : undefined}>
      <StatusBadge tone={tone} pulse={status === 'connecting' || status === 'reconnecting'}>
        {t(`live.connection.${status}`)}
        {status === 'connected' && time ? (
          <span className="hidden font-normal opacity-80 sm:inline"> · {time}</span>
        ) : null}
      </StatusBadge>
    </span>
  )
}

function AttendanceArrow() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const leftFacetId = `attendance-chevron-left-${uid}`
  const rightFacetId = `attendance-chevron-right-${uid}`
  const diamondId = `attendance-chevron-gem-${uid}`

  return (
    <span aria-hidden="true" className="ds-hex-toggle ds-interactive size-10 shrink-0">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="size-6 drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)] transition-transform duration-200 ease-out group-open:rotate-180"
      >
        <defs>
          <linearGradient id={leftFacetId} x1="5" y1="8.5" x2="12" y2="18.5" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--color-ds-accent-soft)" />
            <stop offset="100%" stopColor="var(--color-ds-accent)" />
          </linearGradient>
          <linearGradient id={rightFacetId} x1="19" y1="8.5" x2="12" y2="18.5" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--color-ds-accent)" />
            <stop offset="100%" stopColor="var(--color-ds-accent-active)" />
          </linearGradient>
          <linearGradient id={diamondId} x1="12" y1="6" x2="12" y2="9.4" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--color-ds-gold-bright)" />
            <stop offset="100%" stopColor="var(--color-ds-gold)" />
          </linearGradient>
        </defs>
        <path d="M12 6 L13.7 7.7 L12 9.4 L10.3 7.7 Z" fill={`url(#${diamondId})`} />
        <path d="M4.2 10.6 L6.2 8.6 L12 14.4 L12 18.4 Z" fill={`url(#${leftFacetId})`} />
        <path d="M19.8 10.6 L17.8 8.6 L12 14.4 L12 18.4 Z" fill={`url(#${rightFacetId})`} />
        <path
          d="M6.2 8.6 L12 14.4 L17.8 8.6"
          stroke="var(--color-ds-gold-bright)"
          strokeOpacity="0.65"
          strokeWidth="0.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  )
}

