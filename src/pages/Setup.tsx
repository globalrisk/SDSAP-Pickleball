import { MixerSetup } from '../components/MixerSetup'
import { RankedSeasonManager } from '../components/RankedSeasonManager'
import { usesRanked } from '../lib/ranked'
import { LeagueLogoField } from '../components/LeagueLogoField'
import { validateLeagueLogo } from '../lib/leagueLogo'
import { Select } from '../components/Select'
import { useConfirm } from '../lib/confirmation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useBeforeUnload, useLocation, useBlocker, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  archiveSeason,
  createManyTeamsWithPlayers,
  createPoolPlayer,
  createSeason,
  createTeamWithPlayers,
  deleteAllSeasonTeams,
  deletePoolPlayer,
  deleteSeasonTeam,
  fetchAssignedPoolPlayerIds,
  fetchMatches,
  fetchPartnershipCounts,
  saveTeamWithPlayers,
  updatePoolPlayer,
  updatePoolPlayerStatus,
} from '../lib/api'
import type { BalancedTeam } from '../lib/balanceTeams'
import { roundRating } from '../lib/ratings'
import { ArchivedSeasonBanner } from '../components/ArchivedSeasonBanner'
import { BalancedTeamsBuilder } from '../components/BalancedTeamsBuilder'
import { LeagueTeamDuelSetup } from '../components/LeagueTeamDuelSetup'
import { SeasonMatchDeletion, SeasonMatchDeletionSummary } from '../components/SeasonMatchDeletion'
import { PicklePrizeSettings, PickleDistribution } from '../components/PicklePrizeSettings'
import { fetchPicklePreview } from '../lib/picklePointsApi'
import { formatPicklePoints, podiumTotal } from '../lib/picklePoints'
import { usePicklePreview } from '../hooks/usePicklePoints'
import { SeasonFormatSelector } from '../components/SeasonFormatSelector'
import { PlayerAccountLinks } from '../components/PlayerAccountLinks'
import { SetupWorkspace } from '../components/SetupWorkspace'
import { SetupSeasonOverview } from '../components/SetupSeasonOverview'
import { RosterLeaveDialog } from '../components/RosterLeaveDialog'
import { SeasonResultsProgress } from '../components/SeasonResultsProgress'
import { summarizeSeasonResults } from '../lib/seasonResults'
import { resolveSetupSection, type SetupSection } from '../lib/setupWorkspace'
import { useMatches } from '../hooks/useMatches'
import { useAuth } from '../context/AuthContext'
import { betErrorMessage, fetchBets } from '../lib/betsApi'
import { ErrorState, PageHeader, SetupBanner } from '../components/Layout'
import { useSeason } from '../context/SeasonContext'
import { useLeague } from '../context/LeagueContext'
import {
  addExistingPlayerToLeague,
  fetchSharedPlayerIdentities,
  updateLeagueBranding,
  updateLeagueDuelGamesPerFixture,
  updateLeagueStatus,
} from '../lib/leagueApi'
import { fetchSeasonRosterIds, saveSeasonRoster, seasonRosterQueryKey } from '../lib/seasonRosterApi'
import { deleteSeason, fetchSeasonDeletionPreview } from '../lib/seasonMatchDeletionApi'
import { useAssignedPoolPlayerIds, usePlayerPool } from '../hooks/usePlayerPool'
import { useTeamsWithPlayers } from '../hooks/useTeams'
import type { DuelGamesPerFixture, PoolPlayer, SeasonFormat, TeamWithPlayers } from '../types'
import { TeamColorField } from '../components/TeamColorField'
import { DEFAULT_TEAM_COLORS } from '../lib/teamColors'
import { findPlayersWithName, playerIdentityLabels } from '../lib/playerIdentity'
import { MatchingPlayers } from '../components/MatchingPlayers'
import { Button, ButtonLink, SegmentedControl, StatusBadge } from '../components/ui'

type PoolStatusFilter = 'active' | 'inactive' | 'all'

const TEAM_COLORS = [
  ...DEFAULT_TEAM_COLORS,
  '#eab308',
  '#22c55e',
  '#3b82f6',
  '#a855f7',
  '#ec4899',
  '#14b8a6',
]

const EMPTY_ROSTER: string[] = []
const EMPTY_PARTNERSHIP_COUNTS = new Map<string, number>()

function pickNextTeamColor(usedColors: string[]): string {
  const used = new Set(usedColors)
  const next = TEAM_COLORS.find((color) => !used.has(color))
  if (next) return next
  return TEAM_COLORS[usedColors.length % TEAM_COLORS.length]
}

const selectClass =
  'min-h-11 w-full rounded-xl border border-[#64748B] bg-[#0B1422] px-3 py-2 text-base text-[#F8FAFC] sm:text-sm [&>span:first-child]:break-words [&>span:first-child]:whitespace-normal'
const inputClass =
  'min-h-11 w-full rounded-xl border border-[#64748B] bg-[#0B1422] px-3 py-2 text-base text-[#F8FAFC] placeholder:text-[#94A3B8] outline-none focus-visible:border-[#34D399] focus-visible:ring-2 focus-visible:ring-[#34D399]/35 aria-invalid:border-[#F87171] sm:text-sm'

function validStartingRating(value: string) {
  const rating = Number(value)
  return Number.isInteger(rating) && rating >= 800 && rating <= 2500
}

function LeagueDuelGamesSettings() {
  const { t } = useTranslation()
  const { league } = useLeague()
  const client = useQueryClient()
  const saved = league.duel_games_per_fixture ?? 1
  const [choice, setChoice] = useState<DuelGamesPerFixture | null>(null)
  const games = choice ?? saved
  const save = useMutation({
    mutationFn: (value: DuelGamesPerFixture) => updateLeagueDuelGamesPerFixture(league.id, value),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['leagues'] })
      setChoice(null)
    },
  })

  return <section className="mb-6 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5 shadow-md">
    <h2 className="ds-section-title text-[#F8FAFC]">{t('leagueDuel.title')}</h2>
    <form className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end" onSubmit={event => {
      event.preventDefault()
      save.mutate(games)
    }}>
      <div>
        <label htmlFor="duel-games-per-fixture" className="block text-sm font-semibold text-[#F8FAFC]">{t('leagueSettings.gamesPerFixture')}</label>
        <p id="duel-games-help" className="mb-2 mt-1 text-sm text-[#B6C2D4]">{t('leagueSettings.gamesPerFixtureHelp')}</p>
        <Select id="duel-games-per-fixture" aria-describedby="duel-games-help" className={selectClass}
          value={String(games)} disabled={save.isPending} onValueChange={value => {
            setChoice(value === '2' ? 2 : 1)
            save.reset()
          }}>
          <option value="1">{t('leagueSettings.oneGame')}</option>
          <option value="2">{t('leagueSettings.twoGames')}</option>
        </Select>
      </div>
      <Button type="submit" variant="primary" disabled={games === saved || save.isPending}>
        {t(save.isPending ? 'leagueSettings.saving' : 'common.save')}
      </Button>
    </form>
    {save.isSuccess ? <p className="mt-3 text-sm text-[#34D399]" role="status">{t('leagueSettings.gamesPerFixtureSaved')}</p> : null}
    {save.error ? <p className="mt-3 text-sm text-[#F87171]" role="alert">{save.error.message}</p> : null}
  </section>
}

function LeagueBrandingForm() {
  const confirm = useConfirm()
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { league } = useLeague()
  const [params, setParams] = useSearchParams()
  const { hash } = useLocation()
  const [name, setName] = useState(league.name)
  const [logoFile, setLogoFile] = useState<File | null>(null)

  useEffect(() => setName(league.name), [league.name])

  useEffect(() => {
    if (hash !== '#league-logo') return
    const logoInput = document.getElementById('league-logo')
    logoInput?.scrollIntoView({ block: 'center' })
    logoInput?.focus({ preventScroll: true })
  }, [hash])

  const mutation = useMutation({
    mutationFn: () => updateLeagueBranding(league.id, name, logoFile),
    onSuccess: async () => {
      if (logoFile && params.has('logoWarning')) {
        setParams(previous => {
          const next = new URLSearchParams(previous)
          next.delete('logoWarning')
          return next
        }, { replace: true })
      }
      setLogoFile(null)
      await queryClient.invalidateQueries({ queryKey: ['leagues'] })
    },
  })
  const statusMutation = useMutation({
    mutationFn: () => updateLeagueStatus(
      league.id,
      league.status === 'active' ? 'archived' : 'active',
    ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['leagues'] })
    },
  })

  const canSave = name.trim() && !mutation.isPending && (!logoFile || !validateLeagueLogo(logoFile))

  return (
    <section className="mb-6 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5 shadow-md">
      <h2 className="ds-section-title text-[#F8FAFC]">{t('workspace.leagueIdentity')}</h2>
      <p className="mt-1 text-sm text-[#B6C2D4]">{t('leagueSettings.description')}</p>
      <form
        className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
        onSubmit={(event) => {
          event.preventDefault()
          if (canSave) mutation.mutate()
        }}
      >
        <div className="space-y-3">
          <label className="block text-sm font-semibold text-[#F8FAFC]">
            {t('leagueSettings.name')}
            <input value={name} disabled={mutation.isPending} onChange={event => { setName(event.target.value); mutation.reset() }}
              aria-invalid={!name.trim() || undefined} aria-describedby={!name.trim() ? 'league-branding-name-error' : undefined}
              className={`mt-1 ${inputClass}`} required />
            {!name.trim() && <span id="league-branding-name-error" className="mt-1 block font-normal text-[#F87171]">{t('leagueCreate.leagueNameRequired')}</span>}
          </label>
          <LeagueLogoField file={logoFile} label={t('leagueSettings.logo')} inputId="league-logo" disabled={mutation.isPending}
            onChange={file => { setLogoFile(file); mutation.reset() }} />
        </div>
        <Button type="submit" variant="primary" disabled={!canSave}>
          {mutation.isPending ? t('leagueSettings.saving') : t('common.save')}
        </Button>
      </form>
      {mutation.isSuccess ? <p className="mt-3 text-sm text-[#34D399]" role="status">{t('leagueSettings.saved')}</p> : null}
      {mutation.error ? <p className="mt-3 text-sm text-[#F87171]" role="alert">{(mutation.error as Error).message}</p> : null}
      <details className="mt-5 border-t border-[#2B3D58] pt-4">
        <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-[#34D399]">{t('workspace.advancedLeague')}</summary>
        <p className="text-sm text-[#B6C2D4]">
          {league.status === 'active' ? t('leagueSettings.archiveHint') : t('leagueSettings.restoreHint')}
        </p>
        <Button
          type="button"
          variant={league.status === 'active' ? 'danger' : 'secondary'}
          className="mt-3"
          disabled={statusMutation.isPending}
          onClick={async () => {
            const key = league.status === 'active' ? 'archiveConfirm' : 'restoreConfirm'
            if (await confirm(t(`leagueSettings.${key}`, { name: league.name }))) statusMutation.mutate()
          }}
        >
          {league.status === 'active' ? t('leagueSettings.archive') : t('leagueSettings.restore')}
        </Button>
        {statusMutation.error ? <p className="mt-3 text-sm text-[#F87171]" role="alert">{(statusMutation.error as Error).message}</p> : null}
      </details>
    </section>
  )
}

function poolOptionsForSlot(
  pool: PoolPlayer[],
  assignedIds: Set<string>,
  seasonRosterIds: Set<string>,
  teamPoolIds: Set<string>,
  slotValue: string,
  otherSlotValue: string,
) {
  return pool.filter((player) => {
    if (player.id === slotValue || player.id === otherSlotValue) return true
    if (teamPoolIds.has(player.id)) return true
    if (player.status !== 'active') return false
    if (!seasonRosterIds.has(player.id)) return false
    return !assignedIds.has(player.id)
  })
}

function PoolPlayerRow({
  player,
  isAssigned,
  archived,
  seasonName,
  playerLabel,
  isOnActiveSeasonTeam,
  isSaving,
  isStatusSaving,
  onSave,
  onDelete,
  onToggleStatus,
}: {
  player: PoolPlayer
  isAssigned: boolean
  archived: boolean
  seasonName?: string
  playerLabel: string
  isOnActiveSeasonTeam: boolean
  isSaving: boolean
  isStatusSaving: boolean
  onSave: (id: string, name: string) => void
  onDelete: (id: string, name: string) => void
  onToggleStatus: (id: string, status: 'active' | 'inactive') => void
}) {
  const { t } = useTranslation()
  const { leaguePath, league } = useLeague()
  const [name, setName] = useState(player.name)

  useEffect(() => {
    setName(player.name)
  }, [player.name])

  const trimmed = name.trim()
  const isDirty = trimmed !== player.name
  const isActive = player.status === 'active'
  const cannotDeactivate = isActive && isOnActiveSeasonTeam

  return (
    <li
      className={`rounded-2xl border ${
        isActive
          ? 'border-[#2B3D58] bg-[#0B1422]'
          : 'border-[#2B3D58]/70 bg-[#0B1422]/65'
      }`}
    >
      <details>
        <summary className="ds-interactive flex min-h-14 cursor-pointer flex-wrap items-center gap-2 rounded-2xl px-3.5 py-3 hover:bg-[#19283D]/50">
          <span className="w-full min-w-0 break-words font-semibold text-[#F8FAFC] sm:w-auto sm:flex-1">{playerLabel}</span>
          <StatusBadge tone={isActive ? 'success' : 'neutral'}>
            {isActive ? t('pool.statusActive') : t('pool.statusInactive')}
          </StatusBadge>
          {seasonName && <span className="text-xs font-medium text-[#B6C2D4]">
            {t(isAssigned ? 'pool.assignedThisSeason' : 'pool.unassignedThisSeason', { season: seasonName })}
          </span>}
        </summary>
        {archived ? (
          <div className="border-t border-[#2B3D58] px-3.5 py-2">
            <ButtonLink to={leaguePath('/players?archived=' + player.id)} variant="tertiary">
              {t('directoryActions.restoreHint')}
            </ButtonLink>
          </div>
        ) : <div className="flex flex-col gap-3 border-t border-[#2B3D58] px-3.5 py-3.5 sm:flex-row sm:flex-wrap sm:items-end">
          <label className="min-w-0 flex-1 text-xs font-medium text-[#B6C2D4]">
            {t('pool.playerNameLabel', { name: player.name })}
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={`mt-1 ${inputClass}`}
            />
          </label>
          <ButtonLink to={leaguePath(`/players/${player.id}`)} variant="secondary">
            {usesRanked(league.id) ? player.name : t('pool.ratingBadge', { rating: roundRating(player.rating) })}
          </ButtonLink>
          <div className="flex min-w-0 flex-col gap-1">
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                onToggleStatus(player.id, isActive ? 'inactive' : 'active')
              }
              disabled={isStatusSaving || cannotDeactivate}
              title={cannotDeactivate ? t('pool.cannotDeactivateOnTeam') : undefined}
            >
              {isStatusSaving
                ? t('pool.saving')
                : isActive
                  ? t('pool.setInactive')
                  : t('pool.setActive')}
            </Button>
            {cannotDeactivate ? (
              <p className="max-w-[14rem] text-[11px] leading-snug text-amber-300">
                {t('pool.cannotDeactivateOnTeam')}
              </p>
            ) : null}
          </div>
          <Button
            type="button"
            variant="primary"
            onClick={() => onSave(player.id, trimmed)}
            disabled={isSaving || !trimmed || !isDirty}
          >
            {isSaving ? t('pool.saving') : t('common.save')}
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() => onDelete(player.id, player.name)}
            disabled={isSaving || isStatusSaving}
          >
            {t('pool.deleteButton')}
          </Button>
        </div>}
      </details>
    </li>
  )
}

function TeamEditForm({
  team,
  seasonId,
  pool,
  assignedIds,
  seasonRosterIds,
  onSaved,
  onDeleted,
  onError,
}: {
  team: TeamWithPlayers
  seasonId: string
  pool: PoolPlayer[]
  assignedIds: Set<string>
  seasonRosterIds: Set<string>
  onSaved: (message: string) => void
  onDeleted: (message: string) => void
  onError: (message: string) => void
}) {
  const confirm = useConfirm()
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const labels = useMemo(() => playerIdentityLabels(pool), [pool])
  const teamPoolIds = useMemo(
    () => new Set(team.players.map((player) => player.pool_player_id)),
    [team.players],
  )
  const [teamName, setTeamName] = useState(team.name)
  const [teamColor, setTeamColor] = useState(team.color)
  const [poolPlayerIds, setPoolPlayerIds] = useState<[string, string]>([
    team.players[0]?.pool_player_id ?? '',
    team.players[1]?.pool_player_id ?? '',
  ])

  const saveMutation = useMutation({
    mutationFn: () =>
      saveTeamWithPlayers(
        seasonId,
        team.id,
        teamName,
        team.players.map((player, index) => ({
          id: player.id,
          poolPlayerId: poolPlayerIds[index],
        })),
        teamColor,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teams'] })
      queryClient.invalidateQueries({ queryKey: ['teams-with-players'] })
      queryClient.invalidateQueries({ queryKey: ['matches'] })
      queryClient.invalidateQueries({ queryKey: ['assigned-pool-players'] })
      onSaved(t('setup.teamUpdated'))
    },
    onError: (err: Error) => onError(t('setup.saveFailed', { message: err.message })),
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteSeasonTeam(seasonId, team.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teams'] })
      queryClient.invalidateQueries({ queryKey: ['teams-with-players'] })
      queryClient.invalidateQueries({ queryKey: ['matches'] })
      queryClient.invalidateQueries({ queryKey: ['assigned-pool-players'] })
      queryClient.invalidateQueries({ queryKey: ['player-pool'] })
      onDeleted(t('setup.deleteTeamSuccess', { name: team.name }))
    },
    onError: (err: Error) => {
      if (err.message.includes('results have been recorded')) {
        onError(t('setup.deleteTeamBlocked'))
        return
      }
      if (err.message.includes('match in progress')) {
        onError(t('setup.deleteTeamPlaying'))
        return
      }
      onError(t('setup.deleteTeamFailed', { message: err.message }))
    },
  })

  const slot1Options = poolOptionsForSlot(
    pool,
    assignedIds,
    seasonRosterIds,
    teamPoolIds,
    poolPlayerIds[0],
    poolPlayerIds[1],
  )
  const slot2Options = poolOptionsForSlot(
    pool,
    assignedIds,
    seasonRosterIds,
    teamPoolIds,
    poolPlayerIds[1],
    poolPlayerIds[0],
  )

  return (
    <form
      className="rounded-2xl border border-[#2B3D58] bg-[#0B1422] p-4 sm:p-5"
      onSubmit={(e) => {
        e.preventDefault()
        saveMutation.mutate()
      }}
    >
      <input
        value={teamName}
        aria-label={t('setup.teamNameLabel')}
        onChange={(e) => setTeamName(e.target.value)}
        className={`mb-4 font-medium ${inputClass}`}
        required
      />

      <div className="mb-4"><TeamColorField value={teamColor} onChange={setTeamColor} disabled={saveMutation.isPending} /></div>
      <div className="space-y-2">
        <Select
          value={poolPlayerIds[0]}
          onValueChange={(value) =>
            setPoolPlayerIds(([_, second]) => [value, second])
          }
          className={selectClass}
          aria-label={t('setup.pickPlayer1')}
          required
        >
          <option value="">{t('setup.pickPlayer1')}</option>
          {slot1Options.map((player) => (
            <option key={player.id} value={player.id}>
              {labels.get(player.id)}
            </option>
          ))}
        </Select>
        <Select
          value={poolPlayerIds[1]}
          onValueChange={(value) =>
            setPoolPlayerIds(([first]) => [first, value])
          }
          className={selectClass}
          aria-label={t('setup.pickPlayer2')}
          required
        >
          <option value="">{t('setup.pickPlayer2')}</option>
          {slot2Options.map((player) => (
            <option key={player.id} value={player.id}>
              {labels.get(player.id)}
            </option>
          ))}
        </Select>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]">
        <Button
          type="submit"
          variant="primary"
          fullWidth
          disabled={
            saveMutation.isPending ||
            deleteMutation.isPending ||
            !poolPlayerIds[0] ||
            !poolPlayerIds[1] ||
            poolPlayerIds[0] === poolPlayerIds[1]
          }
        >
          {saveMutation.isPending ? t('setup.savingTeam') : t('setup.saveTeam')}
        </Button>
        <Button
          type="button"
          variant="danger"
          disabled={saveMutation.isPending || deleteMutation.isPending}
          onClick={async () => {
            if (await confirm(t('setup.deleteTeamConfirm', { name: team.name }), { tone: 'danger' })) {
              deleteMutation.mutate()
            }
          }}
        >
          {deleteMutation.isPending
            ? t('setup.deleteTeamWorking')
            : t('setup.deleteTeamButton')}
        </Button>
      </div>
    </form>
  )
}

export function SetupPage() {
  const confirm = useConfirm()
  const { t } = useTranslation()
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const { league, leaguePath } = useLeague()
  const { user } = useAuth()
  const { selectedSeason, activeSeason, isSelectedSeasonActive, setSelectedSeasonId, registerSeasonChangeGuard, isLoading: seasonsLoading, isError: seasonsError, error: seasonsQueryError } =
    useSeason()
  const { data: teams, isError, error, refetch: refetchTeams } = useTeamsWithPlayers()
  const selectedMatchesQuery = useMatches()
  const selectedMatches = selectedMatchesQuery.data
  const { data: pool = [], isSuccess: membersReady, isError: poolError, error: poolQueryError, refetch: refetchPool } = usePlayerPool()
  const { data: assignedPoolIds = [] } = useAssignedPoolPlayerIds()
  const seasonRosterQuery = useQuery({
    queryKey: seasonRosterQueryKey(selectedSeason?.id),
    queryFn: () => fetchSeasonRosterIds(selectedSeason!.id),
    enabled: !!selectedSeason,
  })
  const {
    data: sharedPlayerIdentities = [],
    isLoading: sharedPlayersLoading,
    isError: sharedPlayersError,
  } = useQuery({
    queryKey: ['shared-player-identities'],
    queryFn: fetchSharedPlayerIdentities,
  })
  const {
    data: partnershipCounts = EMPTY_PARTNERSHIP_COUNTS,
    isLoading: isPartnershipHistoryLoading,
  } = useQuery({
    queryKey: ['partnership-counts', league.id],
    queryFn: () => fetchPartnershipCounts(league.id),
  })
  const { data: activeSeasonAssignedIds = [] } = useQuery({
    queryKey: ['assigned-pool-players', activeSeason?.id],
    queryFn: () => fetchAssignedPoolPlayerIds(activeSeason!.id),
    enabled: !!activeSeason,
  })
  const { data: activeSeasonMatches } = useQuery({
    queryKey: ['matches', activeSeason?.id, league.id],
    queryFn: () => fetchMatches(activeSeason!.id, league.id),
    enabled: !!activeSeason,
  })
  const [feedback, setFeedback] = useState<{
    text: string
    tone: 'ok' | 'error'
  } | null>(null)
  const [newSeasonName, setNewSeasonName] = useState('')
  const [newSeasonFormat, setNewSeasonFormat] = useState<SeasonFormat>('round_robin')
  const isMixer = selectedSeason?.format === 'mixer'
  const isDuel = selectedSeason?.format === 'team_duel'
  const hasPrizes = isDuel || isMixer
  const archivePreview = usePicklePreview(activeSeason?.format === 'team_duel' || activeSeason?.format === 'mixer' ? activeSeason.id : undefined)
  const [preparingArchive, setPreparingArchive] = useState(false)
  const duelRosterLocked = (isDuel || isMixer) && (!selectedMatches || selectedMatches.length > 0)
  const rosterReadOnly = !isSelectedSeasonActive || duelRosterLocked
  const activeSection = resolveSetupSection(searchParams.get('section'))
  const sectionHeading = useRef<HTMLHeadingElement>(null)
  const previousSection = useRef(activeSection)
  useEffect(() => {
    if (previousSection.current === activeSection) return
    previousSection.current = activeSection
    if (window.location.hash) return
    window.scrollTo(0, 0)
    if (document.activeElement?.id !== 'setup-section') {
      sectionHeading.current?.focus({ preventScroll: true })
    }
  }, [activeSection])
  const selectedPreview = usePicklePreview(hasPrizes ? selectedSeason?.id : undefined)
  const seasonBets = useQuery({
    queryKey: ['bets', 'setup-review', league.id, user?.id],
    queryFn: () => fetchBets(league.id),
    enabled: activeSection === 'finish' && !!user && isSelectedSeasonActive,
    refetchOnWindowFocus: 'always',
  })
  const unsettledBetCount = seasonBets.data?.filter(bet => bet.seasonId === selectedSeason?.id && (bet.state === 'accepted' || bet.state === 'review')).length
  const [showAddPlayer, setShowAddPlayer] = useState(false)
  const [addedMemberId, setAddedMemberId] = useState<string | null>(null)
  const memberParam = activeSection === 'members' ? searchParams.get('member') : null
  const [showNewSeason, setShowNewSeason] = useState(false)
  function navigateSection(section: SetupSection) {
    setFeedback(null)
    setSearchParams(previous => {
      const next = new URLSearchParams(previous)
      next.set('section', section)
      next.delete('member')
      return next
    })
  }
  const [newPoolName, setNewPoolName] = useState('')
  const [newPoolRating, setNewPoolRating] = useState('1500')
  const [existingPoolPlayerId, setExistingPoolPlayerId] = useState('')
  const [existingPoolRating, setExistingPoolRating] = useState('1500')
  const [addPlayerMode, setAddPlayerMode] = useState<'existing' | 'new'>('existing')
  useEffect(() => {
    if (!memberParam) return
    setShowAddPlayer(true)
    setAddPlayerMode('existing')
    setExistingPoolPlayerId(memberParam)
  }, [memberParam, league.id])
  const [poolStatusFilter, setPoolStatusFilter] = useState<PoolStatusFilter>('active')
  const [poolSearch, setPoolSearch] = useState('')
  const [rosterEdit, setRosterEdit] = useState<{ seasonId: string; ids: string[] } | null>(null)
  const [pendingSeasonChange, setPendingSeasonChange] = useState<(() => void) | null>(null)
  const [rosterSearch, setRosterSearch] = useState('')
  const [selectedOnly, setSelectedOnly] = useState(false)
  const seasonRosterDraft = rosterEdit && rosterEdit.seasonId === selectedSeason?.id
    ? rosterEdit.ids
    : seasonRosterQuery.data ?? EMPTY_ROSTER

  function setSeasonRosterDraft(ids: string[] | ((current: string[]) => string[])) {
    if (!selectedSeason) return
    setFeedback(null)
    setRosterEdit(current => {
      const draft = current?.seasonId === selectedSeason.id ? current.ids : seasonRosterDraft
      const updated = typeof ids === 'function' ? ids(draft) : ids
      const changed = updated.length !== seasonRosterIds.size || updated.some(id => !seasonRosterIds.has(id))
      return changed ? { seasonId: selectedSeason.id, ids: updated } : null
    })
  }
  const [newTeam, setNewTeam] = useState({
    name: '',
    color: '',
    poolPlayerId1: '',
    poolPlayerId2: '',
  })

  const assignedIds = useMemo(() => new Set(assignedPoolIds), [assignedPoolIds])
  const seasonRosterIds = useMemo(
    () => new Set(seasonRosterQuery.data ?? []),
    [seasonRosterQuery.data],
  )
  const draftRosterIds = useMemo(() => new Set(seasonRosterDraft), [seasonRosterDraft])
  const seasonRosterDirty = seasonRosterDraft.length !== seasonRosterIds.size
    || seasonRosterDraft.some((id) => !seasonRosterIds.has(id))

  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    seasonRosterDirty && (currentLocation.pathname !== nextLocation.pathname
      || currentLocation.search !== nextLocation.search),
  )
  useBeforeUnload(event => {
    if (!seasonRosterDirty) return
    event.preventDefault()
    event.returnValue = ''
  })
  useEffect(() => registerSeasonChangeGuard((seasonId, proceed) => {
    if (seasonId === selectedSeason?.id) return
    if (seasonRosterDirty) setPendingSeasonChange(() => proceed)
    else proceed()
  }), [registerSeasonChangeGuard, seasonRosterDirty, selectedSeason?.id])

  const rosterSearchTerm = rosterSearch.trim().toLowerCase()
  const visibleRoster = pool.filter(player =>
    (!rosterReadOnly || seasonRosterIds.has(player.id))
    && (!selectedOnly || draftRosterIds.has(player.id))
    && player.name.toLowerCase().includes(rosterSearchTerm),
  )
  const activeSeasonAssigned = useMemo(
    () => new Set(activeSeasonAssignedIds),
    [activeSeasonAssignedIds],
  )
  const activeUnassigned = useMemo(
    () =>
      pool.filter(
        (player) => player.status === 'active'
          && seasonRosterIds.has(player.id)
          && !assignedIds.has(player.id),
      ),
    [pool, assignedIds, seasonRosterIds],
  )
  const poolLabels = useMemo(() => playerIdentityLabels(pool), [pool])
  const archivedIds = useMemo(() => new Set(sharedPlayerIdentities.filter(player => player.status === 'archived').map(player => player.id)), [sharedPlayerIdentities])
  const sharedLabels = useMemo(() => playerIdentityLabels(sharedPlayerIdentities), [sharedPlayerIdentities])
  const matchingMembers = findPlayersWithName(sharedPlayerIdentities.filter(player => !archivedIds.has(player.id)), newPoolName)

  const activeCount = useMemo(
    () => pool.filter((player) => player.status === 'active').length,
    [pool],
  )
  const inactiveCount = pool.length - activeCount
  const visiblePool = useMemo(() => {
    const query = poolSearch.trim().toLocaleLowerCase()
    return pool.filter((player) => {
      if (poolStatusFilter !== 'all' && player.status !== poolStatusFilter) return false
      return !query || poolLabels.get(player.id)?.toLocaleLowerCase().includes(query)
    })
  }, [pool, poolLabels, poolSearch, poolStatusFilter])
  const availableSharedPlayers = useMemo(() => {
    const leaguePlayerIds = new Set(pool.map((player) => player.id))
    return sharedPlayerIdentities.filter((player) => player.status !== 'archived' && !leaguePlayerIds.has(player.id))
  }, [pool, sharedPlayerIdentities])
  const seasonResults = summarizeSeasonResults(selectedMatches ?? [])
  const recordedCount = summarizeSeasonResults(activeSeasonMatches ?? []).completed

  function invalidateSeasonData() {
    return Promise.all(['seasons', 'teams', 'teams-with-players', 'matches', 'assigned-pool-players', 'season-roster']
      .map(key => queryClient.invalidateQueries({ queryKey: [key] })))
  }

  const addPoolMutation = useMutation({
    mutationFn: ({ name, rating }: { name: string; rating: number }) =>
      createPoolPlayer(league.id, name, rating),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['player-pool'] })
      queryClient.invalidateQueries({ queryKey: ['shared-player-identities'] })
      setNewPoolName('')
      setNewPoolRating('1500')
      setShowAddPlayer(false)
      setFeedback({ text: t('pool.added'), tone: 'ok' })
    },
    onError: (err: Error) =>
      setFeedback({
        text: t('pool.saveFailed', { message: err.message }),
        tone: 'error',
      }),
  })

  const addExistingPoolMutation = useMutation({
    mutationFn: ({ playerId, rating }: { playerId: string; rating: number }) =>
      addExistingPlayerToLeague(league.id, playerId, rating),
    onSuccess: async (_data, variables) => {
      const playerName = sharedPlayerIdentities.find(
        (player) => player.id === variables.playerId,
      )?.name
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['player-pool', league.id] }),
        queryClient.invalidateQueries({ queryKey: ['shared-player-identities'] }),
      ])
      setAddedMemberId(variables.playerId)
      if (memberParam) setSearchParams(previous => {
        const next = new URLSearchParams(previous)
        next.delete('member')
        return next
      }, { replace: true })
      setExistingPoolPlayerId('')
      setExistingPoolRating('1500')
      setShowAddPlayer(false)
      setFeedback({
        text: t('pool.addedExisting', { name: playerName ?? t('pool.existingPlayer') }),
        tone: 'ok',
      })
    },
    onError: (err: Error) =>
      setFeedback({
        text: t('pool.saveFailed', { message: err.message }),
        tone: 'error',
      }),
  })

  const updatePoolMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => updatePoolPlayer(id, name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['player-pool'] })
      queryClient.invalidateQueries({ queryKey: ['shared-player-identities'] })
      setFeedback({ text: t('pool.updated'), tone: 'ok' })
    },
    onError: (err: Error) =>
      setFeedback({
        text: t('pool.saveFailed', { message: err.message }),
        tone: 'error',
      }),
  })

  const updatePoolStatusMutation = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string
      status: 'active' | 'inactive'
    }) => updatePoolPlayerStatus(league.id, id, status),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['player-pool'] })
      setFeedback({
        text:
          variables.status === 'active'
            ? t('pool.statusSetActive')
            : t('pool.statusSetInactive'),
        tone: 'ok',
      })
    },
    onError: (err: Error) => {
      if (err.message.includes('cannot be set inactive')) {
        setFeedback({ text: t('pool.cannotDeactivateOnTeam'), tone: 'error' })
        return
      }
      setFeedback({
        text: t('pool.saveFailed', { message: err.message }),
        tone: 'error',
      })
    },
  })

  const deletePoolMutation = useMutation({
    mutationFn: (id: string) => deletePoolPlayer(league.id, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['player-pool'] })
      queryClient.invalidateQueries({ queryKey: ['shared-player-identities'] })
      setFeedback({ text: t('pool.deleted'), tone: 'ok' })
    },
    onError: (err: Error) =>
      setFeedback({
        text: t('pool.deleteFailed', { message: err.message }),
        tone: 'error',
      }),
  })

  const archiveMutation = useMutation({
    mutationFn: ({ seasonId, fingerprint }: { seasonId: string; fingerprint?: string }) => archiveSeason(seasonId, fingerprint),
    onSuccess: (season) => {
      invalidateSeasonData()
      void queryClient.invalidateQueries({ queryKey: ['player-rankings'] })
      void queryClient.invalidateQueries({ queryKey: ['pickle-points'] })
      void queryClient.invalidateQueries({ queryKey: ['pickle-preview'] })
      setSelectedSeasonId(season.id)
      setFeedback({ text: t('setup.archiveSuccess', { name: season.name }), tone: 'ok' })
    },
    onError: (err: Error) =>
      setFeedback({ text: t('setup.archiveFailed', { message: err.message }), tone: 'error' }),
  })

  const deleteSeasonMutation = useMutation({
    mutationFn: async (seasonId: string) => {
      const preview = await fetchSeasonDeletionPreview(seasonId)
      if (!preview.canDelete) throw new Error('SEASON_DELETE_BLOCKED')
      if (!await confirm(t('entireSeasonDeletion.confirm', { name: preview.seasonName }), {
        title: t('entireSeasonDeletion.button'),
        confirmLabel: t('entireSeasonDeletion.button'),
        tone: 'danger',
        details: <SeasonMatchDeletionSummary preview={preview} entireSeason />,
      })) return null

      await deleteSeason(preview, crypto.randomUUID())
      return preview.seasonName
    },
    onSuccess: async (name) => {
      if (name === null) return
      await Promise.all([
        invalidateSeasonData(),
        queryClient.invalidateQueries({ queryKey: ['bets'] }),
        queryClient.invalidateQueries({ queryKey: ['pickle-points'] }),
        queryClient.invalidateQueries({ queryKey: ['rotation'] }),
      ])
      navigateSection('overview')
      setFeedback({ text: t('entireSeasonDeletion.success', { name }), tone: 'ok' })
    },
    onError: (error: Error) => {
      void queryClient.invalidateQueries({ queryKey: ['seasons', league.id] })
      const message = error.message.includes('SEASON_DELETE_BLOCKED') ? t('entireSeasonDeletion.blocked')
        : error.message.includes('SEASON_DELETE_STALE') ? t('entireSeasonDeletion.stale')
          : t('entireSeasonDeletion.failed', { message: error.message })
      setFeedback({ text: message, tone: 'error' })
    },
  })

  const createSeasonMutation = useMutation({
    mutationFn: (name: string) => createSeason(name, league.id, newSeasonFormat),
    onSuccess: (season) => {
      invalidateSeasonData()
      setSelectedSeasonId(season.id)
      setNewSeasonName('')
      setShowNewSeason(false)
      navigateSection('roster')
      setFeedback({ text: t('setup.newSeasonSuccess', { name: season.name }), tone: 'ok' })
    },
    onError: (err: Error) =>
      setFeedback({ text: t('setup.newSeasonFailed', { message: err.message }), tone: 'error' }),
  })

  const seasonRosterMutation = useMutation({
    mutationFn: ({ seasonId, ids }: { seasonId: string; ids: string[] }) => saveSeasonRoster(seasonId, ids),
    onSuccess: async (_data, { seasonId, ids }) => {
      const key = seasonRosterQueryKey(seasonId)
      await queryClient.cancelQueries({ queryKey: key, exact: true })
      queryClient.setQueryData(key, ids)
      setRosterEdit(null)
      setFeedback({ text: t('setup.seasonRosterSaved'), tone: 'ok' })
      await Promise.all([
        invalidateSeasonData(),
        queryClient.invalidateQueries({ queryKey: ['league-duel-draft'] }),
      ])
    },
  })
  const canSaveRoster = !!selectedSeason && !rosterReadOnly && seasonRosterQuery.isSuccess

  function closeRosterDialog() {
    setPendingSeasonChange(null)
    blocker.reset?.()
  }

  function continueAfterRoster() {
    setPendingSeasonChange(null)
    if (blocker.state === 'blocked') blocker.proceed()
    else pendingSeasonChange?.()
  }

  async function saveRosterAndContinue() {
    if (seasonRosterDirty) {
      if (!selectedSeason || !canSaveRoster) return
      try {
        await seasonRosterMutation.mutateAsync({ seasonId: selectedSeason.id, ids: seasonRosterDraft })
      } catch {
        return
      }
    }
    continueAfterRoster()
  }

  const createTeamMutation = useMutation({
    mutationFn: (payload: {
      name: string
      color: string
      poolPlayerIds: [string, string]
    }) => createTeamWithPlayers(selectedSeason!.id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teams'] })
      queryClient.invalidateQueries({ queryKey: ['teams-with-players'] })
      queryClient.invalidateQueries({ queryKey: ['assigned-pool-players'] })
      setNewTeam({ name: '', color: '', poolPlayerId1: '', poolPlayerId2: '' })
      setFeedback({ text: t('setup.teamCreated'), tone: 'ok' })
    },
    onError: (err: Error) =>
      setFeedback({
        text: t('setup.createTeamFailed', { message: err.message }),
        tone: 'error',
      }),
  })

  const balanceTeamsMutation = useMutation({
    mutationFn: (payload: {
      name: string
      color: string
      poolPlayerIds: [string, string]
    }[]) => createManyTeamsWithPlayers(selectedSeason!.id, payload),
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ['teams'] })
      queryClient.invalidateQueries({ queryKey: ['teams-with-players'] })
      queryClient.invalidateQueries({ queryKey: ['assigned-pool-players'] })
      setFeedback({ text: t('setup.balancedTeamsCreated', { count }), tone: 'ok' })
    },
    onError: (err: Error) =>
      setFeedback({
        text: t('setup.balancedTeamsFailed', { message: err.message }),
        tone: 'error',
      }),
  })

  const deleteTeamsMutation = useMutation({
    mutationFn: () => deleteAllSeasonTeams(selectedSeason!.id),
    onSuccess: () => {
      invalidateSeasonData()
      queryClient.invalidateQueries({ queryKey: ['player-pool'] })
      setFeedback({ text: t('setup.deleteTeamsSuccess'), tone: 'ok' })
    },
    onError: (err: Error) => {
      if (err.message.includes('results have been recorded')) {
        setFeedback({ text: t('setup.deleteTeamsBlocked'), tone: 'error' })
        return
      }
      setFeedback({
        text: t('setup.deleteTeamsFailed', { message: err.message }),
        tone: 'error',
      })
    },
  })

  async function handleArchiveSeason() {
    if (!activeSeason || preparingArchive || archiveMutation.isPending) return
    setPreparingArchive(true)
    try {
      let fingerprint: string | undefined
      let message = t('setup.archiveConfirm', { name: activeSeason.name, count: recordedCount })
      if (activeSeason.format === 'team_duel' || activeSeason.format === 'mixer') {
        const preview = await fetchPicklePreview(activeSeason.id)
        queryClient.setQueryData(['pickle-preview', activeSeason.id], preview)
        if (!preview.configured || !preview.complete || !preview.valid || (activeSeason.format === 'mixer' ? !preview.podium : preview.squads.length !== 2)) {
          setFeedback({ text: t('pickle.notReady'), tone: 'error' })
          return
        }
        fingerprint = preview.fingerprint
        const payouts = preview.podium
          ? preview.podium.map(p => `#${p.rank} · ${p.name} · ${formatPicklePoints(p.amount)}`)
          : preview.squads.map((squad) => `${squad.name}: ${formatPicklePoints(squad.total)} · ${t('pickle.each')}: ${squad.share === null ? '—' : formatPicklePoints(squad.share)}`)
        if (preview.podium) payouts.push(t('pickle.podiumTotal') + ' ' + podiumTotal(preview.podium))
        message = [message, ...payouts, t('pickle.archiveWarning')].join('\n\n')
      }
      if (await confirm(message)) archiveMutation.mutate({ seasonId: activeSeason.id, fingerprint })
    } catch (err) {
      setFeedback({ text: t('setup.archiveFailed', { message: (err as Error).message }), tone: 'error' })
    } finally {
      setPreparingArchive(false)
    }
  }

  async function handleStartNewSeason(e: React.FormEvent) {
    e.preventDefault()
    const name = newSeasonName.trim()
    if (!name) return
    if (!await confirm(t('setup.newSeasonConfirm', { name }))) return
    createSeasonMutation.mutate(name)
  }

  function addPoolPlayer(allowMatchingName = false) {
    const name = newPoolName.trim()
    if (!name || addPoolMutation.isPending || sharedPlayersLoading || sharedPlayersError || (!allowMatchingName && matchingMembers.length)) return
    const rating = Number(newPoolRating)
    if (!validStartingRating(newPoolRating)) {
      setFeedback({ text: t('pool.ratingInvalid'), tone: 'error' })
      return
    }
    addPoolMutation.mutate({ name, rating })
  }

  function chooseMatchingMember(id: string) {
    const member = pool.find(player => player.id === id)
    if (member) {
      setPoolSearch(member.name)
      setPoolStatusFilter('all')
      setShowAddPlayer(false)
    } else {
      setExistingPoolPlayerId(id)
      setAddPlayerMode('existing')
    }
    setNewPoolName('')
  }

  function handleAddExistingPoolPlayer(e: React.FormEvent) {
    e.preventDefault()
    if (!membersReady || addExistingPoolMutation.isPending || !availableSharedPlayers.some(player => player.id === existingPoolPlayerId)) return
    const rating = Number(existingPoolRating)
    if (!validStartingRating(existingPoolRating)) {
      setFeedback({ text: t('pool.ratingInvalid'), tone: 'error' })
      return
    }
    addExistingPoolMutation.mutate({ playerId: existingPoolPlayerId, rating })
  }

  function handleCreateTeam(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedSeason) return
    if (!activeUnassigned.some((player) => player.id === newTeam.poolPlayerId1)
      || !activeUnassigned.some((player) => player.id === newTeam.poolPlayerId2)) {
      setFeedback({ text: t('setup.seasonRosterSelectionChanged'), tone: 'error' })
      return
    }
    createTeamMutation.mutate({
      name: newTeam.name.trim(),
      color: newTeam.color || pickNextTeamColor((teams ?? []).map((team) => team.color)),
      poolPlayerIds: [newTeam.poolPlayerId1, newTeam.poolPlayerId2],
    })
  }

  function handleCreateBalancedTeams(balanced: BalancedTeam[]) {
    if (!selectedSeason) return

    const usedColors = (teams ?? []).map((team) => team.color)
    const payloads = balanced.map((team) => {
      const color = pickNextTeamColor(usedColors)
      usedColors.push(color)
      return {
        name: `${team.playerNames[0]} / ${team.playerNames[1]}`,
        color,
        poolPlayerIds: team.poolPlayerIds,
      }
    })

    balanceTeamsMutation.mutate(payloads)
  }

  async function handleDeleteAllTeams() {
    if (!selectedSeason) return
    if ((recordedCount ?? 0) > 0) {
      setFeedback({ text: t('setup.deleteTeamsBlocked'), tone: 'error' })
      return
    }
    if (!await confirm(t('setup.deleteTeamsConfirm'), { tone: 'danger' })) return
    deleteTeamsMutation.mutate()
  }

  async function handleDeletePoolPlayer(id: string, name: string) {
    if (!await confirm(t('pool.deleteConfirm', { name }), { tone: 'danger' })) return
    deletePoolMutation.mutate(id)
  }

  const createSlot1Options = activeUnassigned.filter(
    (player) => player.id !== newTeam.poolPlayerId2,
  )
  const createSlot2Options = activeUnassigned.filter(
    (player) => player.id !== newTeam.poolPlayerId1,
  )

  const addedMember = activeSection === 'members' ? pool.find(player => player.id === addedMemberId) : undefined
  const canStageAddedMember = canSaveRoster && addedMember?.status === 'active' && !seasonRosterIds.has(addedMember.id)

  function stageAddedMember() {
    if (!addedMember || !canStageAddedMember) return
    navigateSection('roster')
    setRosterSearch(addedMember.name)
    setSelectedOnly(false)
    setSeasonRosterDraft([...seasonRosterDraft, addedMember.id])
    setAddedMemberId(null)
  }

  const sectionError = ['overview', 'roster', 'teams', 'prizes', 'finish'].includes(activeSection) && seasonsError ? seasonsQueryError
    : ['overview', 'teams'].includes(activeSection) && isError ? error
    : ['overview', 'roster', 'teams', 'members'].includes(activeSection) && poolError ? poolQueryError : null

  if (league.status === 'archived') {
    const archivedSection = activeSection === 'prizes' ? 'prizes' : 'settings'
    return (
      <SetupWorkspace section={archivedSection} onSectionChange={navigateSection} season={selectedSeason} leagueName={league.name} archivedLeague>
        <PageHeader headingRef={sectionHeading} title={t(`workspace.titles.${archivedSection}`)} subtitle={t(`workspace.descriptions.${archivedSection}`)} />
        <p className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 text-sm text-amber-100">
          {t('leagueSettings.archivedReadOnly')}
        </p>
        <div className="mt-5">
          {archivedSection === 'settings' ? <><LeagueBrandingForm /><PicklePrizeSettings scope="league" /></>
            : seasonsLoading ? <p role="status" className="text-[#B6C2D4]">{t('common.loading')}</p>
            : hasPrizes ? <PicklePrizeSettings scope="season" />
            : <section className="rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5">
              <p className="text-sm text-[#B6C2D4]">{t('workspace.prizesTeamDuelOnly')}</p>
              <Button type="button" variant="tertiary" onClick={() => navigateSection('settings')} className="mt-2">{t('workspace.sections.settings')}</Button>
            </section>}
        </div>
      </SetupWorkspace>
    )
  }

  return (
    <div>
      <SetupBanner />
      <SetupWorkspace section={activeSection} onSectionChange={navigateSection} season={selectedSeason} leagueName={league.name}>
      <RosterLeaveDialog
        open={blocker.state === 'blocked' || pendingSeasonChange !== null}
        canSave={!seasonRosterDirty || canSaveRoster}
        dirty={seasonRosterDirty}
        saving={seasonRosterMutation.isPending}
        error={seasonRosterMutation.error ? (seasonRosterMutation.error as Error).message : null}
        onStay={closeRosterDialog}
        onDiscard={() => {
          setRosterEdit(null)
          seasonRosterMutation.reset()
          continueAfterRoster()
        }}
        onSave={() => void saveRosterAndContinue()}
      />
      <ArchivedSeasonBanner />
      <PageHeader
        headingRef={sectionHeading}
        title={t(isMixer && activeSection === 'teams' ? 'mixer.title' : `workspace.titles.${activeSection}`)}
        subtitle={t(isMixer && activeSection === 'teams' ? 'mixer.roster' : `workspace.descriptions.${activeSection}`)}
      />

      {activeSection === 'overview' && usesRanked(league.id) && !seasonsLoading && !seasonsError && (
        <RankedSeasonManager key={league.id} playing={!!activeSeason && (!activeSeasonMatches || (
          activeSeasonMatches.some(m=>m.status==='scheduled') &&
          activeSeasonMatches.some(m=>m.status==='completed' || m.live_status==='playing')
        ))} />
      )}
      {!seasonsLoading && !selectedSeason && !['overview', 'members', 'accounts', 'settings'].includes(activeSection) ? <div className="mb-5 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-4 text-sm text-[#B6C2D4]">
        <p>{t('workspace.noSeason')}</p><Button type="button" variant="tertiary" onClick={() => navigateSection('overview')} className="mt-2">{t('workspace.sections.overview')}</Button>
      </div> : null}

      {feedback && (
        <p
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          className={`mb-4 rounded-xl px-4 py-3 text-sm font-medium ${
            feedback.tone === 'error'
              ? 'border border-[#F87171]/50 bg-[#F87171]/10 text-red-100'
              : 'border border-[#34D399]/40 bg-[#34D399]/10 text-emerald-100'
          }`}
        >
          {feedback.text}
        </p>
      )}

      {sectionError ? <><ErrorState message={(sectionError as Error).message} /><Button type="button" variant="secondary" onClick={() => { void queryClient.invalidateQueries({ queryKey: ['seasons', league.id] }); void refetchTeams(); void refetchPool() }} className="mt-3">{t('workspace.retry')}</Button></> : <>
      {seasonsLoading && ['overview', 'roster', 'teams', 'prizes', 'finish'].includes(activeSection) ? <p role="status" className="mb-5 text-sm text-[#B6C2D4]">{t('common.loading')}</p> : null}
      {activeSection === 'overview' && selectedSeason ? (
        seasonRosterQuery.error || selectedMatchesQuery.error ? <>
          <ErrorState message={(seasonRosterQuery.error ?? selectedMatchesQuery.error)!.message} />
          <Button type="button" variant="secondary" onClick={() => { void seasonRosterQuery.refetch(); void selectedMatchesQuery.refetch() }} className="mt-3">{t('workspace.retry')}</Button>
        </> : <SetupSeasonOverview
          season={selectedSeason}
          rosterCount={seasonRosterIds.size}
          teams={teams ?? []}
          results={seasonResults}
          preview={selectedPreview.data}
          isLoading={seasonRosterQuery.isPending || selectedMatchesQuery.isPending || !teams || (hasPrizes && selectedPreview.isPending)}
          onSectionChange={navigateSection}
          leaguePath={leaguePath}
          canCreateSeason={!seasonsLoading && !activeSeason}
          onCreateSeason={() => setShowNewSeason(true)}
        />
      ) : null}

      {activeSection === 'accounts' ? <PlayerAccountLinks key={league.id} /> : null}
      {activeSection === 'prizes' && !seasonsLoading && selectedSeason && (hasPrizes
        ? <PicklePrizeSettings scope="season" />
        : <section className="rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5">
          <p className="text-sm text-[#B6C2D4]">{t('workspace.prizesTeamDuelOnly')}</p>
          <Button type="button" variant="tertiary" onClick={() => navigateSection('overview')} className="mt-2">{t('workspace.backToOverview')}</Button>
        </section>)}

      {activeSection === 'settings' ? (
        <div>
          <LeagueBrandingForm />
          <LeagueDuelGamesSettings key={league.id} />
          <PicklePrizeSettings scope="league" />
          <ButtonLink to={leaguePath('/admin/leagues/new')} variant="secondary">
            {t('league.create')}
          </ButtonLink>
        </div>
      ) : null}

      {activeSection === 'members' ? (
      <>
      <section className="mb-8 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="ds-section-title text-[#F8FAFC]">{t('workspace.membersCount', { count: pool.length })}</h2>
        <Button type="button" variant={showAddPlayer ? 'secondary' : 'primary'} aria-expanded={showAddPlayer} aria-controls="add-league-player" onClick={() => setShowAddPlayer(value => !value)}>{t(showAddPlayer ? 'common.close' : 'workspace.addPlayer')}</Button>
        </div>
        <p className="mt-1 text-sm text-[#B6C2D4]">{t('pool.description')}</p>
        {canStageAddedMember && <Button type="button" variant="tertiary" onClick={stageAddedMember} className="mt-2">
          {t('pool.addToRoster', { name: addedMember?.name, season: selectedSeason?.name })}
        </Button>}

        {showAddPlayer ? <div id="add-league-player" className="mt-4 rounded-2xl border border-[#2B3D58] bg-[#19283D] p-4">
          <h3 className="text-sm font-bold text-[#F8FAFC]">{t('pool.addToLeagueTitle')}</h3>
          <div className="mt-3">
            <SegmentedControl
              ariaLabel={t('pool.addToLeagueTitle')}
              value={addPlayerMode}
              onValueChange={setAddPlayerMode}
              fullWidth
              options={[
                { value: 'existing', label: t('pool.useExisting') },
                { value: 'new', label: t('pool.createAndAdd') },
              ]}
            />
          </div>
          {addPlayerMode === 'existing' ? (
          <div className="mt-4">
          <h3 className="text-sm font-bold text-[#F8FAFC]">{t('pool.addExistingTitle')}</h3>
          <p className="mt-1 text-sm text-[#B6C2D4]">{t('pool.addExistingDescription')}</p>
          {memberParam && membersReady && !sharedPlayersLoading && !sharedPlayersError && !availableSharedPlayers.some(player => player.id === memberParam)
            && <p role="status" className="mt-2 text-sm text-amber-300">{t('pool.memberUnavailable')}</p>}
          {sharedPlayersLoading || !membersReady ? (
            <p className="mt-3 text-sm text-[#B6C2D4]">{t('common.loading')}</p>
          ) : sharedPlayersError ? (
            <p className="mt-3 text-sm text-[#F87171]">{t('pool.sharedPlayersLoadFailed')}</p>
          ) : availableSharedPlayers.length === 0 ? (
            <p className="mt-3 text-sm text-[#B6C2D4]">{t('pool.noExistingAvailable')}</p>
          ) : (
            <form
              onSubmit={handleAddExistingPoolPlayer}
              className="mt-3 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end"
            >
              <label className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-xs font-medium text-[#B6C2D4]">
                  {t('pool.existingPlayer')}
                </span>
                <Select
                  value={existingPoolPlayerId}
                  onValueChange={(value) => setExistingPoolPlayerId(value)}
                  className={selectClass}
                  required
                >
                  <option value="">{t('pool.existingPlayerPlaceholder')}</option>
                  {availableSharedPlayers.map((player) => (
                    <option key={player.id} value={player.id}>
                      {sharedLabels.get(player.id)}
                      {sharedLabels.get(player.id) === player.name && player.leagueNames.length > 0
                        ? ` · ${player.leagueNames.join(', ')}`
                        : ''}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="flex w-full flex-col gap-1 sm:w-36">
                <span className="text-xs font-medium text-[#B6C2D4]">{t('pool.ratingLabel')}</span>
                <input
                  type="number"
                  min={800}
                  max={2500}
                  step={1}
                  value={existingPoolRating}
                  inputMode="numeric"
                  aria-invalid={!validStartingRating(existingPoolRating) || undefined}
                  aria-describedby={!validStartingRating(existingPoolRating) ? 'existing-rating-error' : undefined}
                  onChange={(event) => setExistingPoolRating(event.target.value)}
                  className={inputClass}
                  required
                />
                {!validStartingRating(existingPoolRating) && <span id="existing-rating-error" className="text-xs text-[#F87171]">{t('pool.ratingInvalid')}</span>}
              </label>
              <Button
                type="submit"
                variant="primary"
                disabled={addExistingPoolMutation.isPending || !validStartingRating(existingPoolRating) || !availableSharedPlayers.some(player => player.id === existingPoolPlayerId)}
              >
                {addExistingPoolMutation.isPending
                  ? t('pool.addingExisting')
                  : t('pool.addExistingButton')}
              </Button>
            </form>
          )}
          </div>
          ) : (
          <div className="mt-4">
        <h3 className="text-sm font-bold text-[#F8FAFC]">{t('pool.addNewTitle')}</h3>
        <form onSubmit={event => { event.preventDefault(); addPoolPlayer() }} className="mt-2 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <input
            value={newPoolName}
            aria-label={t('pool.addPlaceholder')}
            onChange={(e) => setNewPoolName(e.target.value)}
            placeholder={t('pool.addPlaceholder')}
            className={`min-w-0 flex-1 ${inputClass}`}
            maxLength={120}
            required
          />
          <label className="flex w-full flex-col gap-1 sm:w-36">
            <span className="text-xs font-medium text-[#B6C2D4]">{t('pool.ratingLabel')}</span>
            <input
              type="number"
              min={800}
              max={2500}
              step={1}
              value={newPoolRating}
              inputMode="numeric"
              aria-invalid={!validStartingRating(newPoolRating) || undefined}
              aria-describedby={!validStartingRating(newPoolRating) ? 'new-rating-error' : undefined}
              onChange={(e) => setNewPoolRating(e.target.value)}
              className={inputClass}
              required
            />
            {!validStartingRating(newPoolRating) && <span id="new-rating-error" className="text-xs text-[#F87171]">{t('pool.ratingInvalid')}</span>}
          </label>
          <Button
            type={matchingMembers.length ? 'button' : 'submit'}
            variant="primary"
            onClick={matchingMembers.length ? () => addPoolPlayer(true) : undefined}
            disabled={sharedPlayersLoading || sharedPlayersError || addPoolMutation.isPending || !validStartingRating(newPoolRating)}
          >
            {addPoolMutation.isPending ? t('pool.adding') : t(matchingMembers.length ? 'players.createDifferent' : 'pool.addButton')}
          </Button>
        </form>
        <MatchingPlayers matches={matchingMembers} labels={sharedLabels}
          actionLabel={id => t(pool.some(player => player.id === id) ? 'players.viewExisting' : 'pool.useExisting')}
          onUse={chooseMatchingMember} />
        {sharedPlayersError && <p className="mt-2 text-sm text-[#F87171]">{t('pool.sharedPlayersLoadFailed')}</p>}
          </div>
          )}
        </div> : null}

        {pool.length > 0 ? (
          <div className="mt-5 space-y-2.5 rounded-2xl border border-[#2B3D58] bg-[#0B1422] p-3">
            <SegmentedControl
              ariaLabel={t('pool.statusFilterLabel')}
              value={poolStatusFilter}
              onValueChange={setPoolStatusFilter}
              fullWidth
              options={(['active', 'inactive', 'all'] as const).map((status) => ({
                value: status,
                label: t(`pool.statusFilter.${status}`, {
                  count: status === 'active' ? activeCount : status === 'inactive' ? inactiveCount : pool.length,
                }),
              }))}
            />
            <label className="block">
              <span className="sr-only">{t('pool.searchLabel')}</span>
              <input
                type="search"
                value={poolSearch}
                onChange={(event) => setPoolSearch(event.target.value)}
                placeholder={t('pool.searchPlaceholder')}
                className={inputClass}
              />
            </label>
          </div>
        ) : null}

        {pool.length === 0 ? (
          <p className="mt-4 text-sm text-[#B6C2D4]">{t('pool.empty')}</p>
        ) : visiblePool.length === 0 ? (
          <p className="mt-4 rounded-xl border border-[#2B3D58] bg-[#0B1422] px-3.5 py-4 text-sm text-[#B6C2D4]">
            {t('pool.noFilterResults')}
          </p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {visiblePool.map((player) => (
              <PoolPlayerRow
                key={player.id}
                player={player}
                archived={archivedIds.has(player.id)}
                isAssigned={assignedIds.has(player.id)}
                seasonName={selectedSeason?.name}
                playerLabel={poolLabels.get(player.id) ?? player.name}
                isOnActiveSeasonTeam={activeSeasonAssigned.has(player.id)}
                isSaving={
                  updatePoolMutation.isPending &&
                  updatePoolMutation.variables?.id === player.id
                }
                isStatusSaving={
                  updatePoolStatusMutation.isPending &&
                  updatePoolStatusMutation.variables?.id === player.id
                }
                onSave={(id, name) => updatePoolMutation.mutate({ id, name })}
                onDelete={handleDeletePoolPlayer}
                onToggleStatus={(id, status) =>
                  updatePoolStatusMutation.mutate({ id, status })
                }
              />
            ))}
          </ul>
        )}
      </section>
      </>
      ) : null}

      {activeSection === 'roster' && selectedSeason && isSelectedSeasonActive && selectedMatches?.length === 0 ? <SeasonFormatSelector season={selectedSeason} locked={false} /> : null}

      {activeSection === 'roster' && selectedSeason ? (
        <section className="mb-6 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5 shadow-md">
          <h2 className="ds-section-title text-[#F8FAFC]">
            {t('setup.seasonRosterTitle', { name: selectedSeason.name })}
          </h2>
          <p className="mt-1 text-sm text-[#B6C2D4]">{t(!isSelectedSeasonActive ? 'setup.seasonRosterArchived' : selectedMatchesQuery.isPending ? 'common.loading' : isMixer ? duelRosterLocked ? 'mixer.locked' : 'mixer.roster' : duelRosterLocked ? 'leagueDuel.frozen' : isDuel ? 'leagueDuel.rosterHelp' : 'setup.seasonRosterHelp', { name: selectedSeason.name })}</p>
          {seasonRosterQuery.isLoading ? <p className="mt-4 text-sm text-[#B6C2D4]">{t('common.loading')}</p> : null}
          {seasonRosterQuery.error ? <div className="mt-4"><ErrorState message={(seasonRosterQuery.error as Error).message} /></div> : null}
          {seasonRosterQuery.isSuccess ? (
            <>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                {rosterReadOnly && <p className="text-sm font-semibold text-[#34D399]">
                  {t('setup.seasonRosterCount', { count: seasonRosterDraft.length })}
                </p>}
                {!rosterReadOnly ? <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="secondary" disabled={seasonRosterMutation.isPending} onClick={() => setSeasonRosterDraft(pool.filter((player) => player.status === 'active').map((player) => player.id))}>
                    {t('setup.seasonRosterSelectAll')}
                  </Button>
                  <Button type="button" variant="secondary" disabled={seasonRosterMutation.isPending} onClick={() => setSeasonRosterDraft([...assignedIds])}>
                    {t('setup.seasonRosterClearUnassigned')}
                  </Button>
                </div> : null}
              </div>
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <label className="min-w-0 flex-1 text-sm font-semibold text-[#F8FAFC]">
                  {t('pool.searchLabel')}
                  <input type="search" value={rosterSearch} onChange={event => setRosterSearch(event.target.value)} className={`mt-1 block ${inputClass}`} />
                </label>
                {!rosterReadOnly && <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
                  <input type="checkbox" checked={selectedOnly} onChange={event => setSelectedOnly(event.target.checked)} className="size-5 accent-[#34D399]" />
                  {t('setup.rosterSelectedOnly')}
                </label>}
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {visibleRoster.map((player) => {
                  const isAssigned = assignedIds.has(player.id)
                  const isInactive = player.status !== 'active'
                  const isSelected = draftRosterIds.has(player.id)
                  return (
                    <label key={player.id} className={`ds-interactive flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 text-sm ${isInactive ? 'border-[#2B3D58]/60 bg-[#0B1422]/60 text-[#94A3B8]' : isSelected ? 'border-[#34D399]/50 bg-[#19283D] text-[#F8FAFC]' : 'border-[#2B3D58] bg-[#0B1422] text-[#F8FAFC] hover:border-[#64748B]'}`}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={!isSelectedSeasonActive || duelRosterLocked || (!isDuel && isAssigned) || (isInactive && !isSelected) || seasonRosterMutation.isPending}
                        onChange={event => {
                          const checked = event.currentTarget.checked
                          setSeasonRosterDraft(current => checked
                            ? [...current, player.id]
                            : current.filter(id => id !== player.id))
                        }}
                        className="size-5 shrink-0 accent-[#34D399]"
                      />
                      <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{poolLabels.get(player.id)}</span>
                      {isAssigned ? <StatusBadge tone="success">{t('setup.seasonRosterOnTeam')}</StatusBadge> : null}
                      {isInactive ? <StatusBadge tone="neutral">{t('pool.statusInactive')}</StatusBadge> : null}
                    </label>
                  )
                })}
              </div>
              {pool.length === 0 ? <p className="mt-4 text-sm text-[#B6C2D4]">{t('setup.seasonRosterEmpty')}</p> : null}
              {pool.length > 0 && visibleRoster.length === 0 && <p className="mt-4 text-sm text-[#B6C2D4]">{t('setup.rosterNoMatches')}</p>}
              {rosterReadOnly && <Button type="button" variant="tertiary" onClick={() => navigateSection('teams')} className="mt-4">
                {t(isMixer ? 'mixer.title' : 'workspace.sections.teams')} ›
              </Button>}
            </>
          ) : null}
        </section>
      ) : null}

      {activeSection === 'roster' && selectedSeason && canSaveRoster && (
        <div data-roster-actions className="sticky bottom-[var(--league-nav-height,0px)] z-10 -mt-4 rounded-2xl border border-[#2B3D58] bg-[#19283D] px-4 py-3 shadow-2xl">
          {seasonRosterMutation.error && <p role="alert" className="mb-2 text-sm text-[#F87171]">
            {t('setup.rosterSaveError')}
          </p>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="status" className="text-sm font-semibold text-[#F8FAFC]">
              {t('setup.seasonRosterCount', { count: seasonRosterDraft.length })}
              {seasonRosterDirty && <span className="block text-xs text-amber-300">{t('setup.rosterUnsaved')}</span>}
            </p>
            <Button type="button" variant="primary" disabled={!seasonRosterDirty || seasonRosterMutation.isPending}
              onClick={() => seasonRosterMutation.mutate({ seasonId: selectedSeason.id, ids: seasonRosterDraft })}>
              {seasonRosterMutation.isPending ? t('common.loading') : t('setup.seasonRosterSave')}
            </Button>
          </div>
        </div>
      )}

      {activeSection === 'roster' && activeSeason && !isSelectedSeasonActive ? (
        <section className="mb-8 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-5 text-sm text-amber-100">
          <p>{t('setup.seasonRosterArchived', { name: selectedSeason?.name })}</p>
          <Button type="button" variant="secondary" onClick={() => setSelectedSeasonId(activeSeason.id)} className="mt-3">
            {t('setup.seasonRosterOpenActive', { name: activeSeason.name })}
          </Button>
        </section>
      ) : null}

      {activeSection === 'finish' && selectedSeason?.status === 'archived' ? <section className="mb-6 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5 shadow-md">
        <h2 className="ds-section-title text-[#F8FAFC]">{t('workspace.seasonFinal')}</h2>
        <p className="mt-2 text-sm text-[#B6C2D4]">{t('workspace.archivedOverviewHelp')}</p>
        <ButtonLink to={leaguePath('/bets?tab=history')} variant="tertiary" className="mt-3">{t('workspace.viewBetHistory')}</ButtonLink>
        {hasPrizes ? selectedPreview.isLoading ? <p className="text-[#B6C2D4]">{t('common.loading')}</p> : selectedPreview.error ? <ErrorState message={selectedPreview.error.message} /> : selectedPreview.data ? <PickleDistribution preview={selectedPreview.data} /> : null : null}
      </section> : null}

      {activeSection === 'finish' && activeSeason && isSelectedSeasonActive ? <section className="mb-6 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5 shadow-md">
        <h2 className="ds-section-title text-[#F8FAFC]">{t('workspace.finishChecklist')}</h2>
        <ul className="mt-2 divide-y divide-[#2B3D58]/80">
          <li className="flex flex-wrap items-center justify-between gap-3 py-4"><div><h3 className="font-semibold text-[#F8FAFC]">{t('workspace.matchResults')}</h3><p className="mt-1 text-sm text-[#B6C2D4]">{selectedMatchesQuery.isLoading ? t('common.loading') : selectedMatchesQuery.error ? t('workspace.resultsUnavailable') : <SeasonResultsProgress results={seasonResults} />}</p></div>{selectedMatches?.length === 0 ? (
            isDuel || isMixer ? <Button type="button" variant="tertiary" onClick={() => navigateSection('teams')}>{t(isMixer ? 'mixer.title' : 'workspace.sections.teams')} ›</Button>
              : <ButtonLink to={leaguePath('/matches#create-fixtures')} variant="tertiary">{t('workspace.generateInMatches')} ›</ButtonLink>
          ) : <ButtonLink to={leaguePath('/matches')} variant="tertiary">{t('nav.matches')} ›</ButtonLink>}</li>
          <li className="flex flex-wrap items-center justify-between gap-3 py-4"><div><h3 className="font-semibold text-[#F8FAFC]">{t('workspace.betSettlements')}</h3><p className="mt-1 text-sm text-[#B6C2D4]">{seasonBets.isLoading ? t('common.loading') : seasonBets.error ? t('workspace.betsUnavailable') : unsettledBetCount === 0 ? t('workspace.betsReady') : t('workspace.betsPending', { count: unsettledBetCount })}</p></div><ButtonLink to={leaguePath('/bets?tab=history')} variant="tertiary">{t('workspace.reviewBets')} ›</ButtonLink></li>
          {hasPrizes ? <li className="flex flex-wrap items-center justify-between gap-3 py-4"><div><h3 className="font-semibold text-[#F8FAFC]">{t('workspace.prizeDistribution')}</h3><p className="mt-1 text-sm text-[#B6C2D4]">{t(archivePreview.data?.configured && archivePreview.data.complete && archivePreview.data.valid ? 'workspace.prizesReady' : 'workspace.prizesReview')}</p></div><Button type="button" variant="tertiary" onClick={() => navigateSection('prizes')}>{t('workspace.sections.prizes')} ›</Button></li> : null}
        </ul>
        {seasonBets.error ? <><ErrorState message={betErrorMessage(seasonBets.error, t)} /><Button type="button" variant="secondary" onClick={() => void seasonBets.refetch()} className="mt-2">{t('workspace.retry')}</Button></> : null}
        {selectedMatchesQuery.error ? <ErrorState message={selectedMatchesQuery.error.message} /> : null}
      </section> : null}

      {activeSection === 'finish' && activeSeason && isSelectedSeasonActive && (
        <section className="mb-8 rounded-2xl border border-amber-400/40 bg-[#111C2E] p-5 shadow-md">
          <h2 className="ds-section-title text-amber-200">{t('setup.archiveTitle')}</h2>
          <p className="mt-1 text-sm text-[#B6C2D4]">{t('setup.archiveDescription')}</p>
          <p className="mt-2 text-sm text-[#B6C2D4]">{t(hasPrizes ? 'pickle.archiveWarning' : 'workspace.archiveResultsWarning')}</p>
          <p className="mt-2 text-sm font-semibold text-[#F8FAFC]">
            {t('setup.activeSeason', { name: activeSeason.name })}
          </p>
          <p className="mt-1 text-sm text-[#B6C2D4]">
            {t('setup.recordedCount', { count: recordedCount })}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="primary"
              onClick={handleArchiveSeason}
              disabled={preparingArchive || archiveMutation.isPending || deleteSeasonMutation.isPending || seasonBets.isPending || seasonBets.isError || unsettledBetCount !== 0 || (hasPrizes && (!archivePreview.data?.configured || !archivePreview.data.complete || activeSeasonMatches?.some((m) => m.status === 'scheduled')))}
            >
              {preparingArchive || archiveMutation.isPending ? t('setup.archiving') : t('workspace.reviewArchive')}
            </Button>
            {hasPrizes ? (
              <Button type="button" variant="tertiary" onClick={() => navigateSection('prizes')}>{t('workspace.sections.prizes')}</Button>
            ) : null}
          </div>
          {hasPrizes ? (
            <div className="mt-3">
              {archivePreview.isLoading ? <p className="text-[#B6C2D4]">{t('common.loading')}</p> : archivePreview.error ? <ErrorState message={archivePreview.error.message} /> : archivePreview.data ? <PickleDistribution preview={archivePreview.data} /> : null}
            </div>
          ) : null}
        </section>
      )}

      {activeSection === 'finish' && selectedSeason && isSelectedSeasonActive && (
        <details className="mb-8 rounded-2xl border border-[#F87171]/40 bg-[#F87171]/10 p-5 shadow-md">
          <summary className="min-h-11 cursor-pointer content-center font-semibold text-[#F87171]">{t('setup.dangerZone')}</summary>
          <p className="mt-2 text-sm text-red-100">{t('entireSeasonDeletion.help')}</p>
          <Button
            type="button"
            variant="danger"
            className="mt-4"
            onClick={() => {
              setFeedback(null)
              deleteSeasonMutation.mutate(selectedSeason.id)
            }}
            disabled={deleteSeasonMutation.isPending || preparingArchive || archiveMutation.isPending}
          >
            {deleteSeasonMutation.isPending ? t('common.loading') : t('entireSeasonDeletion.button')}
          </Button>
        </details>
      )}

      {activeSection === 'overview' && !seasonsLoading && !activeSeason && (showNewSeason || !selectedSeason) && (
        <section className="mb-8 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5 shadow-md">
          <h2 className="ds-section-title text-[#F8FAFC]">{t('setup.newSeasonTitle')}</h2>
          <p className="mt-1 text-sm text-[#B6C2D4]">{t('setup.newSeasonDescription')}</p>
          <form onSubmit={handleStartNewSeason} className="mt-4 flex flex-col gap-3 sm:flex-row">
            <Select aria-label={t('leagueDuel.chooseFormat')} value={newSeasonFormat} onValueChange={(value) => setNewSeasonFormat(value as SeasonFormat)} className={selectClass}>
              <option value="round_robin">{t('leagueDuel.roundRobin')}</option><option value="team_duel">{t('leagueDuel.title')}</option><option value="mixer">Free Style</option>
            </Select>
            <input
              value={newSeasonName}
              aria-label={t('setup.newSeasonPlaceholder')}
              onChange={(e) => setNewSeasonName(e.target.value)}
              placeholder={t('setup.newSeasonPlaceholder')}
              className={`min-w-0 flex-1 ${inputClass}`}
              required
            />
            <Button
              type="submit"
              variant="primary"
              disabled={createSeasonMutation.isPending}
            >
              {createSeasonMutation.isPending
                ? t('setup.creatingSeason')
                : t('setup.newSeasonButton')}
            </Button>
          </form>
        </section>
      )}

      {activeSection === 'teams' && isMixer && selectedSeason && selectedMatches && seasonRosterQuery.data && (
        <MixerSetup refresh={invalidateSeasonData} key={selectedSeason.id + seasonRosterQuery.data.join()} season={selectedSeason}
          rosterIds={seasonRosterQuery.data} pool={pool} editable={isSelectedSeasonActive && !selectedMatches.length} />
      )}
      {activeSection === 'teams' && isDuel && selectedSeason ? <LeagueTeamDuelSetup key={selectedSeason.id} season={selectedSeason} rosterIds={seasonRosterQuery.data ?? []} teams={teams ?? []} fixtures={selectedMatches} hasFixtures={!selectedMatches || selectedMatches.length > 0 || !isSelectedSeasonActive} editable={isSelectedSeasonActive} /> : null}

      {activeSection === 'teams' && !isMixer && !isDuel && selectedSeason && isSelectedSeasonActive && selectedMatchesQuery.isSuccess && (
        <section className="mb-5 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5 shadow-md">
          <h2 className="ds-card-title text-[#F8FAFC]">{t('matches.createTitle')}</h2>
          {selectedMatches?.length ? (
            <ButtonLink to={leaguePath('/matches')} variant="tertiary" className="mt-1">{t('workspace.viewFixtures')}</ButtonLink>
          ) : !teams ? (
            <p className="text-sm text-[#B6C2D4]">{t('common.loading')}</p>
          ) : teams.length < 2 ? (
            <p className="mt-1 text-sm text-[#B6C2D4]">{t('matches.createNeedTeams')}</p>
          ) : (
            <>
              <p className="mt-1 text-sm text-[#B6C2D4]">{t('matches.createDescription')}</p>
              <ButtonLink to={leaguePath('/matches#create-fixtures')} variant="primary" className="mt-3">{t('workspace.generateInMatches')}</ButtonLink>
            </>
          )}
        </section>
      )}

      {activeSection === 'teams' && !isMixer && !isDuel ? (
        <section className="mb-6">
          <h2 className="ds-section-title mb-3 text-[#F8FAFC]">{t('setup.currentTeams')}</h2>
          {(teams ?? []).length === 0 ? <p className="rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-4 text-sm text-[#B6C2D4]">{t('setup.noTeams')}</p> : null}
          <div className="space-y-3">
            {(teams ?? []).map((team) => isSelectedSeasonActive ? (
              <details key={team.id} className="rounded-2xl border border-[#2B3D58] bg-[#111C2E] shadow-md">
                <summary className="ds-interactive flex min-h-14 cursor-pointer flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 font-semibold text-[#F8FAFC] hover:bg-[#19283D]/50">
                  <span className="min-w-0 break-words">{team.name}</span>
                  <span className="min-w-0 break-words text-xs font-normal text-[#B6C2D4]">{team.players.map((player) => player.name).join(' · ')}</span>
                </summary>
                <div className="border-t border-[#2B3D58] p-2.5">
                  <TeamEditForm
                    team={team}
                    seasonId={selectedSeason!.id}
                    pool={pool}
                    assignedIds={assignedIds}
                    seasonRosterIds={seasonRosterIds}
                    onSaved={(message) => setFeedback({ text: message, tone: 'ok' })}
                    onDeleted={(message) => setFeedback({ text: message, tone: 'ok' })}
                    onError={(message) => setFeedback({ text: message, tone: 'error' })}
                  />
                </div>
              </details>
            ) : (
              <div key={team.id} className="rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-4 shadow-md">
                <h3 className="font-semibold text-[#F8FAFC]">{team.name}</h3>
                <p className="mt-1 text-sm text-[#B6C2D4]">{team.players.map((player) => player.name).join(' · ')}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {activeSection === 'teams' && !isMixer && !isDuel && isSelectedSeasonActive && (
        <section className="mb-8 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5 shadow-md">
          <h2 className="ds-section-title text-[#F8FAFC]">{t('setup.createTeamTitle')}</h2>
          <p className="mt-1 text-sm text-[#B6C2D4]">{t('setup.createTeamDescription')}</p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2B3D58] bg-[#19283D] p-3.5">
            <p className="text-sm font-semibold text-[#F8FAFC]">{t('setup.seasonRosterTeamSummary', { count: seasonRosterIds.size, available: activeUnassigned.length })}</p>
            <Button type="button" variant="tertiary" onClick={() => navigateSection('roster')}>
              {t('setup.seasonRosterManage')}
            </Button>
            {activeUnassigned.length % 2 !== 0 && <p className="w-full text-sm text-amber-300">{t('setup.rosterOddPlayers')}</p>}
          </div>
          {seasonRosterQuery.error ? <div className="mt-3"><ErrorState message={(seasonRosterQuery.error as Error).message} /></div> : null}
          {activeUnassigned.length < 2 && (
            <p className="mt-2 text-sm text-amber-300">{t('setup.notEnoughPlayers')}</p>
          )}

          <div className="mt-4 rounded-2xl border border-[#2B3D58] bg-[#0B1422] p-4">
            <h3 className="ds-card-title text-[#F8FAFC]">
              {t('setup.balancedTeamsTitle')}
            </h3>
            <p className="mt-1 text-sm text-[#B6C2D4]">{t('setup.balancedTeamsDescription')}</p>
            <BalancedTeamsBuilder
              hideRatings={usesRanked(league.id)}
              key={activeUnassigned.map((player) => player.id).sort().join(':')}
              players={activeUnassigned}
              partnershipCounts={partnershipCounts}
              isHistoryLoading={isPartnershipHistoryLoading}
              isPending={balanceTeamsMutation.isPending || deleteTeamsMutation.isPending}
              onCreate={handleCreateBalancedTeams}
            />
          </div>

          <form onSubmit={handleCreateTeam} className="mt-6 space-y-3 border-t border-[#2B3D58] pt-6">
            <p className="text-sm font-semibold text-[#F8FAFC]">{t('setup.createTeamManual')}</p>
            <TeamColorField value={newTeam.color || pickNextTeamColor((teams ?? []).map(team => team.color))} onChange={color => setNewTeam(previous => ({ ...previous, color }))} disabled={createTeamMutation.isPending} />
            <input
              value={newTeam.name}
              aria-label={t('setup.teamNameLabel')}
              onChange={(e) => setNewTeam((prev) => ({ ...prev, name: e.target.value }))}
              placeholder={t('setup.teamNamePlaceholder')}
              className={inputClass}
              required
            />
            <Select
              value={newTeam.poolPlayerId1}
              onValueChange={(value) =>
                setNewTeam((prev) => ({ ...prev, poolPlayerId1: value }))
              }
              className={selectClass}
              aria-label={t('setup.pickPlayer1')}
              required
            >
              <option value="">{t('setup.pickPlayer1')}</option>
              {createSlot1Options.map((player) => (
                <option key={player.id} value={player.id}>
                  {poolLabels.get(player.id)}
                </option>
              ))}
            </Select>
            <Select
              value={newTeam.poolPlayerId2}
              onValueChange={(value) =>
                setNewTeam((prev) => ({ ...prev, poolPlayerId2: value }))
              }
              className={selectClass}
              aria-label={t('setup.pickPlayer2')}
              required
            >
              <option value="">{t('setup.pickPlayer2')}</option>
              {createSlot2Options.map((player) => (
                <option key={player.id} value={player.id}>
                  {poolLabels.get(player.id)}
                </option>
              ))}
            </Select>
            <Button
              type="submit"
              variant="primary"
              fullWidth
              disabled={
                createTeamMutation.isPending ||
                activeUnassigned.length < 2 ||
                !newTeam.poolPlayerId1 ||
                !newTeam.poolPlayerId2 ||
                newTeam.poolPlayerId1 === newTeam.poolPlayerId2
              }
            >
              {createTeamMutation.isPending
                ? t('setup.creatingTeam')
                : t('setup.createTeamButton')}
            </Button>
          </form>
        </section>
      )}

      {activeSection === 'teams' && !isDuel && isSelectedSeasonActive && selectedSeason && !!activeSeasonMatches?.length ? <div className="mb-8"><SeasonMatchDeletion season={selectedSeason} fixtures={activeSeasonMatches} busy={deleteTeamsMutation.isPending || createTeamMutation.isPending || balanceTeamsMutation.isPending} /></div> : null}

      {activeSection === 'teams' && !isMixer && !isDuel && isSelectedSeasonActive && (teams ?? []).length > 0 ? (
        <details className="mb-8 rounded-2xl border border-[#F87171]/40 bg-[#F87171]/10 p-5 shadow-md">
          <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-[#F87171]">{t('setup.dangerZone')}</summary>
          <p className="mt-2 text-sm text-red-100">{t('setup.deleteTeamsHint')}</p>
          <Button
            type="button"
            variant="danger"
            className="mt-3"
            onClick={handleDeleteAllTeams}
            disabled={deleteTeamsMutation.isPending || balanceTeamsMutation.isPending || createTeamMutation.isPending || recordedCount > 0}
          >
            {deleteTeamsMutation.isPending ? t('setup.deleteTeamsWorking') : t('setup.deleteTeamsButton')}
          </Button>
        </details>
      ) : null}

      </>}
      </SetupWorkspace>
    </div>
  )
}
