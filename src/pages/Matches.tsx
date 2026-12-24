import { PlayerPicker } from '../components/PlayerPicker'
import { usesRanked } from '../lib/ranked'
import { Select } from '../components/Select'
import { useConfirm } from '../lib/confirmation'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { createSeasonMatches } from '../lib/api'
import { MatchCard } from '../components/MatchCard'
import { ArchivedSeasonBanner } from '../components/ArchivedSeasonBanner'
import { ErrorState, PageHeader, SetupBanner } from '../components/Layout'
import { useSeason } from '../context/SeasonContext'
import { useMatches } from '../hooks/useMatches'
import { useTeams } from '../hooks/useTeams'
import { useAuth } from '../context/AuthContext'
import { useLeague } from '../context/LeagueContext'
import { resolveMatchLineups, seasonMatchPlayers } from '../lib/playerMatches'
import { useBetData } from '../hooks/useBets'
import { usePlayerPool } from '../hooks/usePlayerPool'
import { matchBettingStatus } from '../lib/matchBetting'
import { formatPicklePoints } from '../lib/picklePoints'
import { betErrorMessage } from '../lib/betsApi'
import { MatchBetPanel } from '../components/MatchBetPanel'
import { useTournamentRealtime } from '../hooks/useTournamentRealtime'
import { blockedDuelGameIds } from '../lib/duelFixtureGames'
import { usePersonalPlayer } from '../hooks/usePersonalPlayer'
import { filterQuery, matchFilters } from '../lib/matchFilters'
export function MatchesPage() {
  const confirm = useConfirm()
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const { isAdmin, user } = useAuth()
  const { league, leaguePath } = useLeague()
  const { hash } = useLocation()
  const scheduleSection = useRef<HTMLElement>(null)
  const [params, setParams] = useSearchParams()
  const bettingOnly = params.get('betting') === 'open'
  const betMatchId = params.get('betMatch')
  const betView = params.get('betView') === 'offers' ? 'offers' : 'offer'
  const { account, wallet, bets } = useBetData({ includeHistory: false })
  const pool = usePlayerPool()
  const playerId = account.data?.playerId
  const activeMember = pool.data?.some(player => player.id === playerId && player.status === 'active')
  const { activeSeason, selectedSeason, isSelectedSeasonActive } = useSeason()
  useTournamentRealtime(selectedSeason?.id)
  useTournamentRealtime(activeSeason?.id !== selectedSeason?.id && usesRanked(league.id) ? activeSeason?.id : undefined)
  const isMixer = selectedSeason?.format === 'mixer'
  const isDuel = selectedSeason?.format === 'team_duel' || isMixer

  const [message, setMessage] = useState<string | null>(null)
  const [createdOffer, setCreatedOffer] = useState<{ matchId: string; seasonId?: string } | null>(null)
  const { data: matches, isError, error, isLoading, refetch } = useMatches()
  const { data: teams } = useTeams()
  const gamesPerFixture = selectedSeason?.duel_draft_plan?.settings.gamesPerFixture
  const blockedGames = useMemo(() => blockedDuelGameIds(matches ?? [], gamesPerFixture), [matches, gamesPerFixture])
  const canBet = !!user && !!playerId && !!activeMember && league.status === 'active' && isSelectedSeasonActive && !!wallet.data && !wallet.isError
  function toggleBet(matchId: string, view: 'offer' | 'offers') {
    if (view === 'offer') setCreatedOffer(null)
    setParams(previous => {
      const next = new URLSearchParams(previous)
      const currentView = previous.get('betView') === 'offers' ? 'offers' : 'offer'
      if (previous.get('betMatch') === matchId && currentView === view) {
        next.delete('betMatch'); next.delete('betView')
      } else {
        next.set('betMatch', matchId); next.set('betView', view)
      }
      return next
    })
  }
  const offersByMatch = useMemo(() => {
    const grouped = new Map<string, NonNullable<typeof bets.data>>()
    for (const bet of bets.data ?? []) {
      if (bet.state !== 'open' || bet.seasonId !== selectedSeason?.id) continue
      const list = grouped.get(bet.matchId) ?? []
      list.push(bet); grouped.set(bet.matchId, list)
    }
    return grouped
  }, [bets.data, selectedSeason?.id])

  const players = useMemo(
    () => seasonMatchPlayers(matches ?? [], selectedSeason?.id, pool.data ?? [], i18n.language),
    [matches, selectedSeason?.id, pool.data, i18n.language],
  )
  const personal = usePersonalPlayer(players, playerId)
  const cacheKey = 'matches:' + league.id + ':' + selectedSeason?.id
  let saved = ''
  try { saved = sessionStorage.getItem(cacheKey) ?? '' } catch { /* optional storage */ }
  const filters = matchFilters(params, saved, personal.player?.id)
  const lookup = players.find(p => p.id === filters.player)
  const playerFilterId = filters.scope === 'mine' ? personal.player?.id : lookup?.id
  const teamFilterId = !isDuel && teams?.some(team => team.id === filters.team) ? filters.team : 'all'
  const activeStatusFilter = filters.status
  const matchCount = matches?.length ?? 0
  const previousSeason = useRef(selectedSeason?.id)
  const serialized = filterQuery(new URLSearchParams(), filters).toString()
  useEffect(() => {
    if (!selectedSeason) return
    const changed = previousSeason.current && previousSeason.current !== selectedSeason.id
    previousSeason.current = selectedSeason.id
    if (changed) {
      setParams({}, { replace: true })
    } else if (!isLoading && !account.isLoading && ['scope','player','team','status'].some(key => params.has(key))) {
      try { sessionStorage.setItem(cacheKey, serialized) } catch { /* optional storage */ }
    }
  }, [cacheKey, selectedSeason, serialized, params, setParams, account.isLoading, isLoading])
  function change(patch: Record<string,string>) {
    setParams(filterQuery(params, { ...filters, ...patch }))
  }
  const reveal = params.get('match')
  const teamCount = teams?.length ?? 0
  const showScheduler = isAdmin && league.status === 'active' && isSelectedSeasonActive && !isLoading && !isError && matchCount === 0
  const canCreateMatches = showScheduler && teamCount >= 2

  useEffect(() => {
    if (hash === '#create-fixtures' && showScheduler) {
      scheduleSection.current?.scrollIntoView({ block: 'start' })
      scheduleSection.current?.focus({ preventScroll: true })
    }
  }, [hash, showScheduler])

  const createMatchesMutation = useMutation({
    mutationFn: () => createSeasonMatches(selectedSeason!.id),
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ['matches', selectedSeason?.id] })
      setMessage(t('matches.createSuccess', { count }))
    },
    onError: (err: Error) => setMessage(t('matches.createFailed', { message: err.message })),
  })

  async function handleCreateMatches() {
    if (!selectedSeason || !canCreateMatches) return
    if (!await confirm(t(isDuel ? 'leagueDuel.generateConfirm' : 'matches.createConfirm', { teams: teamCount }))) return
    createMatchesMutation.mutate()
  }

  const filtered = useMemo(() => {
    return (matches ?? []).filter((m) => {
      if (bettingOnly && (!canBet || matchBettingStatus(m) !== 'open')) return false
      if (m.id === reveal || m.id === betMatchId) return true
      if (activeStatusFilter === 'results' && m.status !== 'completed' && m.status !== 'forfeit') return false
      if (activeStatusFilter === 'upcoming' && m.status !== 'scheduled') return false
      if (playerFilterId) {
        const { homeIds, awayIds } = resolveMatchLineups(m)
        if (!homeIds.includes(playerFilterId) && !awayIds.includes(playerFilterId)) return false
      }

      if (!isDuel && teamFilterId !== 'all') {
        return m.home_team_id === teamFilterId || m.away_team_id === teamFilterId
      }

      return true
    })
  }, [matches, activeStatusFilter, isDuel, playerFilterId, teamFilterId, bettingOnly, canBet, reveal, betMatchId])

  if (isError && !matches) return <><ErrorState message={(error as Error).message} /><button className="min-h-11 text-emerald-300" onClick={() => void refetch()}>{t("workspace.retry")}</button></>

  return (
    <div>
      <SetupBanner />
      <ArchivedSeasonBanner />
      <PageHeader
        title={t('matches.title')}
        subtitle={t(isMixer ? 'mixer.matchesSubtitle' : isDuel ? 'matches.duelSubtitle' : 'matches.subtitle', { count: matchCount })}

      />



      {showScheduler && isMixer && <Link className="inline-flex min-h-11 items-center text-emerald-300" to={leaguePath('/setup?section=teams')}>{t('mixer.title')}</Link>}
      {showScheduler && !isMixer && (
        <section id="create-fixtures" ref={scheduleSection} tabIndex={-1} className="mb-6 scroll-mt-2 rounded-xl border border-slate-700/80 bg-[#0b111e] p-4 shadow-md sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">
                {t('matches.createTitle')}
              </h2>
              <p className="mt-1 text-sm text-slate-400">{t(isDuel ? 'leagueDuel.generateDescription' : 'matches.createDescription')}</p>
              {matchCount === 0 && teamCount < 2 && (
                <p className="mt-1 text-sm text-amber-300">{t('matches.createNeedTeams')}</p>
              )}
            </div>
            <button
              type="button"
              onClick={handleCreateMatches}
              disabled={!canCreateMatches || createMatchesMutation.isPending}
              className="min-h-11 shrink-0 rounded-lg bg-emerald-600 px-4 py-3 text-sm font-medium text-white hover:bg-emerald-500 active:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 sm:py-2"
            >
              {createMatchesMutation.isPending
                ? t('matches.creating')
                : t('matches.createButton')}
            </button>
          </div>
          {message && (
            <p className="mt-3 rounded-lg border border-emerald-400/35 bg-emerald-950/45 px-3 py-2 text-sm text-emerald-200">{message}</p>
          )}
        </section>
      )}

      {personal.playerId && !personal.player && !isLoading && !pool.isLoading && <p className="text-sm text-amber-200">{t('personal.playerUnavailable')}</p>}
      <div data-match-controls className="sticky top-[var(--league-header-height)] z-10 grid gap-1 bg-[#090e1b] py-2 text-sm">
        <div className="flex gap-1">
          {(['mine','all'] as const).map(scope => scope === 'mine' && !personal.player ?
            <Link key={scope} className="grid min-h-11 flex-1 place-items-center text-emerald-300" to={leaguePath('/')}>{t('personal.chooseName')}</Link> :
            <button key={scope} className="min-h-11 flex-1 rounded-lg bg-slate-900 aria-pressed:bg-emerald-700" aria-pressed={!lookup && filters.scope === scope}
              onClick={() => change({scope, player:'', team:'all', betting:'', betMatch:'', betView:''})}>{t('ux.'+scope)}</button>)}
        </div>
        <div className="flex gap-2">
          <PlayerPicker id="match-player-filter" players={players} personal={personal.player?.id} value={lookup?.id ?? ''}
            onValueChange={player => change({player: player === personal.player?.id ? '' : player, scope:player === personal.player?.id ? 'mine' : 'all',team:'all',betMatch:'',betView:'',betting:''})} />
          {!isDuel && <Select value={teamFilterId} onValueChange={team => change({team,scope:'all',player:''})} className="min-w-0 flex-1">
            <option value="all">{t('matches.filterByTeam')}</option>
            {teams?.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
          </Select>}
        </div>
        <div className="grid grid-cols-3 gap-1">
          {['all','upcoming','results'].map(status => <button key={status} aria-pressed={activeStatusFilter === status}
            className="min-h-11 rounded-lg text-slate-300 aria-pressed:bg-emerald-950 aria-pressed:text-emerald-200" onClick={() => change({status, betMatch:'',betView:''})}>
            {t(status === 'all' ? 'filter.all' : 'ux.'+status)}
          </button>)}
        </div>
      </div>

      <details className="mb-3"><summary className="cursor-pointer py-3 font-semibold text-emerald-300">{t('matchBets.heading')}</summary>
      <div className="mb-5 rounded-xl border border-slate-700/80 bg-[#0b111e] p-4 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-semibold text-white">{t('matchBets.heading')}</h2><p className="mt-1 text-sm text-slate-400">{t('matchBets.help')}</p></div>
          <Link to={leaguePath('/bets?tab=mine')} className="inline-flex min-h-11 items-center rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm font-semibold text-emerald-300 transition-colors hover:bg-slate-800 hover:text-emerald-200">{t('matchBets.manage')}</Link>
        </div>
        {user ? account.isLoading || pool.isLoading || (playerId && wallet.isLoading) ? <p className="mt-3 text-sm text-slate-400">{t('common.loading')}</p>
          : account.error || pool.error || wallet.error ? <div className="mt-3"><ErrorState message={betErrorMessage(account.error ?? pool.error ?? wallet.error, t)} /></div>
            : !playerId ? <p className="mt-3 text-sm text-amber-300">{t('bets.unlinked')}</p>
              : !activeMember ? <p className="mt-3 text-sm text-amber-300">{t('bets.inactive')}</p>
                : wallet.data ? <p className="mt-3 text-sm text-slate-300">{t('bets.available')}: <strong className="text-emerald-300">{formatPicklePoints(wallet.data.available)}</strong></p> : null
          : <Link to={leaguePath('/login')} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-emerald-300 underline hover:text-emerald-200">{t('matchBets.signIn')}</Link>}
        {canBet ? <label className="mt-3 flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-200"><input type="checkbox" checked={bettingOnly} onChange={event => { change(event.target.checked ? { betting:'open', scope:'all', status:'all', team:'all', player:'' } : { betting:'' }) }} className="size-5 accent-emerald-500" />{t('matchBets.eligibleOnly')}</label> : null}
        {bets.error ? <div className="mt-3"><ErrorState message={betErrorMessage(bets.error, t)} /><button type="button" onClick={() => void bets.refetch()} className="min-h-11 text-sm font-semibold text-emerald-300 underline">{t('workspace.retry')}</button></div> : null}
      </div>
      </details>

      {filtered.length > 0 && (
        <p className="mb-4 text-sm text-slate-400">
          {t('matches.showing', { count: filtered.length })}
        </p>
      )}

      {isLoading || (bettingOnly && (account.isLoading || pool.isLoading || (!!playerId && wallet.isLoading))) ? <p role="status" className="text-sm text-slate-400">{t('common.loading')}</p> : filtered.length === 0 ? (
        <div className="text-sm text-slate-400">{t('matches.empty')}
          {matchCount ? <button className="block min-h-11 text-emerald-300" onClick={() => change(activeStatusFilter === 'upcoming' ? {status:'results'} : {scope:'all',player:'',team:'all',status:'all',betting:''})}>{t(activeStatusFilter === 'upcoming' ? 'ux.results' : 'ux.all')}</button>
          : <Link className="block py-3 text-emerald-300" to={leaguePath('/')}>{t('nav.home')}</Link>}</div>
      ) : (
        <div className="space-y-4">
          {filtered.map((match) => (
            <div key={match.id} id={`match-${match.id}`} data-scroll-row={match.id} tabIndex={-1}><MatchCard match={match} waitingForFirstGame={blockedGames.has(match.id)} showForm={!bettingOnly && betMatchId !== match.id} betting={user && (playerId || isAdmin) && isSelectedSeasonActive && league.status === 'active' ? <>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-800 pt-3">
                {canBet && matchBettingStatus(match) === 'open' ? <button type="button" aria-expanded={betMatchId === match.id && betView === 'offer'} aria-controls={betMatchId === match.id ? `match-bets-${match.id}` : undefined} onClick={() => toggleBet(match.id, 'offer')} className="min-h-11 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500">{t('matchBets.bet')} <span aria-hidden="true">{betMatchId === match.id && betView === 'offer' ? '▴' : '▾'}</span></button>
                  : matchBettingStatus(match) === 'closed' ? <p className="text-xs text-slate-400">{t('matchBets.closed')}</p> : null}
                {(offersByMatch.get(match.id)?.length ?? 0) > 0 ? <button type="button" aria-expanded={betMatchId === match.id && betView === 'offers'} aria-controls={betMatchId === match.id ? `match-bets-${match.id}` : undefined} onClick={() => toggleBet(match.id, 'offers')} className={`min-h-11 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors ${betMatchId === match.id && betView === 'offers' ? 'border-amber-400/50 bg-amber-950/50 text-amber-200' : 'border-slate-700 bg-slate-900/80 text-emerald-300 hover:bg-slate-800'}`}>{t('matchBets.offers', { count: offersByMatch.get(match.id)!.length })} <span aria-hidden="true">{betMatchId === match.id && betView === 'offers' ? '▴' : '▾'}</span></button> : null}
              </div>
              {createdOffer?.matchId === match.id && createdOffer.seasonId === selectedSeason?.id ? <p role="status" className="mt-3 rounded-xl border border-emerald-400/35 bg-emerald-950/45 p-3 text-sm font-semibold text-emerald-200">{t('bets.created')}</p> : null}
              {betMatchId === match.id ? <MatchBetPanel key={`${match.id}:${playerId ?? user.id}`} match={match} playerId={playerId} wallet={wallet.data} pool={pool.data ?? []} offers={offersByMatch.get(match.id) ?? []} view={betView} eligible={canBet} onViewChange={view => toggleBet(match.id, view)} onCreated={() => {
                setCreatedOffer({ matchId: match.id, seasonId: selectedSeason?.id })
                setParams(previous => {
                  if (previous.get('betMatch') !== match.id) return previous
                  const next = new URLSearchParams(previous)
                  next.delete('betMatch'); next.delete('betView')
                  return next
                }, { replace: true })
              }} /> : null}
            </> : undefined} /></div>
          ))}
        </div>
      )}
    </div>
  )
}
