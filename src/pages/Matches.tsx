import { useMatchPlayerMeta } from '../hooks/useMatchPlayerMeta'
import { MatchFeed } from '../components/MatchFeed'
import { PlayerPicker } from '../components/PlayerPicker'
import { usesRanked } from '../lib/ranked'
import { Select } from '../components/Select'
import { useConfirm } from '../lib/confirmation'
import { useLocation, useSearchParams } from 'react-router-dom'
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
import { Button, ButtonLink, Card, EmptyPanel, LoadingPanel, NoticeBanner, SegmentedControl } from '../components/ui'
export function MatchesPage() {
  const { honors } = useMatchPlayerMeta()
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
  const filters = matchFilters(params, personal.player?.id)
  const lookup = players.find(p => p.id === filters.player)
  const playerFilterId = filters.scope === 'mine' ? personal.player?.id : lookup?.id
  const teamFilterId = !isDuel && teams?.some(team => team.id === filters.team) ? filters.team : 'all'
  const activeStatusFilter = filters.status
  const matchCount = matches?.length ?? 0
  const previousSeason = useRef(selectedSeason?.id)
  useEffect(() => {
    if (!selectedSeason) return
    if (previousSeason.current && previousSeason.current !== selectedSeason.id) setParams({}, { replace: true })
    previousSeason.current = selectedSeason.id
  }, [selectedSeason, setParams])
  function change(patch: Record<string, string>) {
    setParams(filterQuery(params, { ...filters, ...patch }))
  }
  const reveal = params.get('match')
  const [expanded, setExpanded] = useState<string>()
  function toggleDetails(id: string) {
    const closing = (betMatchId ?? reveal ?? expanded) === id
    setExpanded(closing ? undefined : id)
    if (!betMatchId && !reveal) return
    setParams(previous => {
      const next = new URLSearchParams(previous)
      next.delete('betMatch')
      next.delete('betView')
      next.delete('match')
      return next
    }, { replace: true })
  }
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

  if (isError && !matches) {
    return (
      <ErrorState
        message={(error as Error).message}
        action={<Button variant="secondary" size="md" onClick={() => void refetch()}>{t('workspace.retry')}</Button>}
      />
    )
  }

  return (
    <div className="space-y-6">
      <SetupBanner />
      <ArchivedSeasonBanner />
      <PageHeader
        title={t('matches.title')}
        subtitle={t(isMixer ? 'mixer.matchesSubtitle' : isDuel ? 'matches.duelSubtitle' : 'matches.subtitle', { count: matchCount })}
      />

      {showScheduler && isMixer && (
        <Card tone="accent">
          <ButtonLink variant="primary" size="lg" showArrow to={leaguePath('/setup?section=teams')}>
            {t('mixer.title')}
          </ButtonLink>
        </Card>
      )}
      {showScheduler && !isMixer && (
        <section id="create-fixtures" ref={scheduleSection} tabIndex={-1} className="scroll-mt-2 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-4 sm:p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="ds-section-title">{t('matches.createTitle')}</h2>
              <p className="mt-1 text-sm text-[#B6C2D4]">{t(isDuel ? 'leagueDuel.generateDescription' : 'matches.createDescription')}</p>
              {matchCount === 0 && teamCount < 2 && (
                <p className="mt-1.5 text-sm font-semibold text-amber-200">{t('matches.createNeedTeams')}</p>
              )}
            </div>
            <Button
              variant="primary"
              size="lg"
              onClick={handleCreateMatches}
              disabled={!canCreateMatches}
              loading={createMatchesMutation.isPending}
              loadingLabel={t('matches.creating')}
              className="w-full shrink-0 sm:w-auto"
            >
              {t('matches.createButton')}
            </Button>
          </div>
          {message && (
            <NoticeBanner tone="success" className="mt-4">{message}</NoticeBanner>
          )}
        </section>
      )}

      {personal.playerId && !personal.player && !isLoading && !pool.isLoading && (
        <NoticeBanner tone="warning">{t('personal.playerUnavailable')}</NoticeBanner>
      )}

      <details>
        <summary className="ds-interactive min-h-11 cursor-pointer rounded-xl border border-[#64748B] bg-[#263750] px-4 py-3 text-sm font-semibold hover:bg-[#304564]">
          {t('feed.filters')} · {filtered.length}/{matchCount}
        </summary>
        <div
          className="-mx-4 border-y border-[#2B3D58] bg-[#080D16]/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:bg-[#111C2E]/95 sm:p-3.5"
        >
          <div className="grid gap-2.5">
            {personal.player ? (
              <SegmentedControl<'mine' | 'all'>
                ariaLabel={t('matches.title')}
                value={lookup ? null : (filters.scope as 'mine' | 'all')}
                onValueChange={(scope) => change({ scope, player: '', team: 'all', betting: '', betMatch: '', betView: '' })}
                options={[
                  { value: 'mine', label: t('ux.mine') },
                  { value: 'all', label: t('ux.all') },
                ]}
              />
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <ButtonLink to={leaguePath('/me?tab=overview')} variant="secondary" size="md" showArrow className="px-3 text-xs sm:text-sm">
                  {t('nav.account')}
                </ButtonLink>
                <SegmentedControl<'all'>
                  ariaLabel={t('matches.title')}
                  value={lookup ? null : 'all'}
                  onValueChange={() => change({ scope: 'all', player: '', team: 'all', betting: '', betMatch: '', betView: '' })}
                  options={[{ value: 'all', label: t('ux.all') }]}
                />
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <PlayerPicker
                id="match-player-filter"
                players={players}
                personal={personal.player?.id}
                value={lookup?.id ?? ''}
                onValueChange={player => change({
                  player: player === personal.player?.id ? '' : player,
                  scope: player === personal.player?.id ? 'mine' : 'all',
                  team: 'all',
                  betMatch: '',
                  betView: '',
                  betting: '',
                })}
              />
              {!isDuel && (
                <Select
                  value={teamFilterId}
                  aria-label={t('matches.filterByTeam')}
                  onValueChange={team => change({ team, scope: 'all', player: '' })}
                  className="min-w-0 flex-1"
                >
                  <option value="all">{t('matches.filterByTeam')}</option>
                  {teams?.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
                </Select>
              )}
            </div>

            <SegmentedControl<'all' | 'upcoming' | 'results'>
              ariaLabel={t('filter.all')}
              value={activeStatusFilter as 'all' | 'upcoming' | 'results'}
              onValueChange={(status) => change({ status, betMatch: '', betView: '' })}
              options={[
                { value: 'all', label: t('filter.all') },
                { value: 'upcoming', label: t('ux.upcoming') },
                { value: 'results', label: t('ux.results') },
              ]}
            />
          </div>
        </div>

        <details className="group rounded-2xl border border-[#2B3D58] bg-[#111C2E]">
          <summary className="ds-interactive flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-3 ds-card-title text-[#F8FAFC] hover:bg-[#19283D]/70">
            <span>{t('matchBets.heading')}</span>
            <span aria-hidden="true" className="text-xl text-[#B6C2D4] group-open:rotate-90">›</span>
          </summary>
          <div className="border-t border-[#2B3D58] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="mt-1 text-sm text-[#B6C2D4]">{t('matchBets.help')}</p>
              </div>
              <ButtonLink to={leaguePath('/bets?tab=mine')} variant="secondary" size="md" showArrow>
                {t('matchBets.manage')}
              </ButtonLink>
            </div>
            {user ? account.isLoading || pool.isLoading || (playerId && wallet.isLoading) ? (
              <p className="mt-3 text-sm text-[#B6C2D4]">{t('common.loading')}</p>
            ) : account.error || pool.error || wallet.error ? (
              <div className="mt-3"><ErrorState message={betErrorMessage(account.error ?? pool.error ?? wallet.error, t)} /></div>
            ) : !playerId ? (
              <p className="mt-3 text-sm text-amber-200">{t('bets.unlinked')}</p>
            ) : !activeMember ? (
              <p className="mt-3 text-sm text-amber-200">{t('bets.inactive')}</p>
            ) : wallet.data ? (
              <p className="mt-3 text-sm text-[#B6C2D4]">
                {t('bets.available')}: <strong className="text-[#34D399]">{formatPicklePoints(wallet.data.available)}</strong>
              </p>
            ) : null : (
              <div className="mt-3">
                <ButtonLink to={leaguePath('/login')} variant="secondary" size="md" showArrow>
                  {t('matchBets.signIn')}
                </ButtonLink>
              </div>
            )}
            {canBet ? (
              <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold text-[#F8FAFC]">
                <input
                  type="checkbox"
                  checked={bettingOnly}
                  onChange={event => { change(event.target.checked ? { betting: 'open', scope: 'all', status: 'all', team: 'all', player: '' } : { betting: '' }) }}
                  className="size-5 accent-[#34D399]"
                />
                {t('matchBets.eligibleOnly')}
              </label>
            ) : null}
            {bets.error ? (
              <div className="mt-3">
                <ErrorState
                  message={betErrorMessage(bets.error, t)}
                  action={<Button variant="secondary" size="md" onClick={() => void bets.refetch()}>{t('workspace.retry')}</Button>}
                />
              </div>
            ) : null}
          </div>
        </details>
      </details>

      {isLoading || (bettingOnly && (account.isLoading || pool.isLoading || (!!playerId && wallet.isLoading))) ? (
        <LoadingPanel label={t('common.loading')} />
      ) : filtered.length === 0 ? (
        <EmptyPanel
          title={t('matches.empty')}
          action={
            matchCount ? (
              <Button
                variant="secondary"
                size="md"
                onClick={() => change(activeStatusFilter === 'upcoming' ? { status: 'results' } : { scope: 'all', player: '', team: 'all', status: 'all', betting: '' })}
              >
                {t(activeStatusFilter === 'upcoming' ? 'ux.results' : 'ux.all')}
              </Button>
            ) : (
              <ButtonLink variant="secondary" size="md" showArrow to={leaguePath('/')}>
                {t('nav.home')}
              </ButtonLink>
            )
          }
        />
      ) : (
        <MatchFeed honors={honors} matches={matches ?? []} visible={filtered} playerId={personal.player?.id}
          players={new Map(pool.data?.map(p => [p.id, p]))}
          names={new Map(players.map(p => [p.id, p.name]))}
          open={betMatchId ?? reveal ?? expanded}
          toggle={toggleDetails}
          details={match => (
              <MatchCard
                focusPlayer={personal.player?.id}
                match={match}
                waitingForFirstGame={blockedGames.has(match.id)}
                showForm={!bettingOnly && betMatchId !== match.id}
                betting={user && (playerId || isAdmin) && isSelectedSeasonActive && league.status === 'active' ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2 border-t border-[#2B3D58] pt-3">
                      {canBet && matchBettingStatus(match) === 'open' ? (
                        <Button
                          variant="secondary"
                          size="md"
                          aria-expanded={betMatchId === match.id && betView === 'offer'}
                          aria-controls={betMatchId === match.id ? `match-bets-${match.id}` : undefined}
                          onClick={() => toggleBet(match.id, 'offer')}
                        >
                          {t('matchBets.bet')} <span aria-hidden="true">{betMatchId === match.id && betView === 'offer' ? '▴' : '▾'}</span>
                        </Button>
                      ) : matchBettingStatus(match) === 'closed' ? (
                        <p className="text-xs font-medium text-[#B6C2D4]">{t('matchBets.closed')}</p>
                      ) : null}
                      {(offersByMatch.get(match.id)?.length ?? 0) > 0 ? (
                        <Button
                          variant="secondary"
                          size="md"
                          aria-expanded={betMatchId === match.id && betView === 'offers'}
                          aria-controls={betMatchId === match.id ? `match-bets-${match.id}` : undefined}
                          onClick={() => toggleBet(match.id, 'offers')}
                          className={betMatchId === match.id && betView === 'offers' ? 'border-amber-400/70 bg-amber-950/60 text-amber-100' : ''}
                        >
                          {t('matchBets.offers', { count: offersByMatch.get(match.id)!.length })} <span aria-hidden="true">{betMatchId === match.id && betView === 'offers' ? '▴' : '▾'}</span>
                        </Button>
                      ) : null}
                    </div>
                    {createdOffer?.matchId === match.id && createdOffer.seasonId === selectedSeason?.id ? (
                      <NoticeBanner tone="success" className="mt-3">{t('bets.created')}</NoticeBanner>
                    ) : null}
                    {betMatchId === match.id ? (
                      <MatchBetPanel
                        key={`${match.id}:${playerId ?? user.id}`}
                        match={match}
                        playerId={playerId}
                        wallet={wallet.data}
                        pool={pool.data ?? []}
                        offers={offersByMatch.get(match.id) ?? []}
                        view={betView}
                        eligible={canBet}
                        onViewChange={view => toggleBet(match.id, view)}
                        onCreated={() => {
                          setCreatedOffer({ matchId: match.id, seasonId: selectedSeason?.id })
                          setParams(previous => {
                            if (previous.get('betMatch') !== match.id) return previous
                            const next = new URLSearchParams(previous)
                            next.delete('betMatch'); next.delete('betView')
                            return next
                          }, { replace: true })
                        }}
                      />
                    ) : null}
                  </>
                ) : undefined}
              />
          )} />
      )}
    </div>
  )
}
