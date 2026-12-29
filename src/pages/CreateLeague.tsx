import { TeamColorField } from '../components/TeamColorField'
import { LeagueLogoField } from '../components/LeagueLogoField'
import { validateLeagueLogo } from '../lib/leagueLogo'
import { Select } from '../components/Select'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  createLeagueWithSetup,
  fetchSharedPlayerIdentities,
  type LeagueSetupPlayer,
} from '../lib/leagueApi'
import { ErrorState, LoadingState, PageHeader } from '../components/Layout'
import { DEFAULT_TEAM_COLORS } from '../lib/teamColors'
import { findPlayersWithName, playerIdentityLabels } from '../lib/playerIdentity'
import { MatchingPlayers } from '../components/MatchingPlayers'
import { reconcileLeagueTeamDrafts, type TeamDraft } from '../lib/leagueTeamDraft'
import { isValidStartingRating, MAX_STARTING_RATING, MIN_STARTING_RATING } from '../lib/ratings'
import { Button } from '../components/ui'

const TEAM_COLORS = [...DEFAULT_TEAM_COLORS, '#eab308', '#22c55e', '#a855f7', '#ec4899', '#14b8a6', '#ef4444']
const inputClass =
  'mt-1 min-h-11 w-full min-w-0 rounded-xl border border-[#64748B] bg-[#0B1422] px-3 text-base text-[#F8FAFC] outline-none focus-visible:border-[#34D399] focus-visible:ring-2 focus-visible:ring-[#34D399]/35 aria-invalid:border-[#F87171] sm:text-sm'

export function CreateLeaguePage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const identitiesQuery = useQuery({
    queryKey: ['shared-player-identities'],
    queryFn: fetchSharedPlayerIdentities,
    select: players => players.filter(player => player.status !== 'archived'),
  })
  const [step, setStep] = useState(1)
  const [name, setName] = useState('')
  const [seasonName, setSeasonName] = useState('Season 1')
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [newPlayers, setNewPlayers] = useState<LeagueSetupPlayer[]>([])
  const [newPlayerName, setNewPlayerName] = useState('')
  const [newPlayerRating, setNewPlayerRating] = useState('1500')
  const [teams, setTeams] = useState<TeamDraft[]>([])
  const [teamRoster, setTeamRoster] = useState<string[]>([])
  const [playerSearch, setPlayerSearch] = useState('')
  const stepHeading = useRef<HTMLHeadingElement>(null)
  const leagueNameInput = useRef<HTMLInputElement>(null)
  const seasonNameInput = useRef<HTMLInputElement>(null)
  const [showNameErrors, setShowNameErrors] = useState(false)
  const missingLeagueName = showNameErrors && !name.trim()
  const missingSeasonName = showNameErrors && !seasonName.trim()
  const invalidLogo = logoFile && validateLeagueLogo(logoFile)

  useEffect(() => {
    if (stepHeading.current) {
      window.scrollTo(0, 0)
      stepHeading.current.focus({ preventScroll: true })
    }
  }, [step])

  const selectedPlayers = useMemo<LeagueSetupPlayer[]>(() => {
    const identities = identitiesQuery.data ?? []
    return [
      ...identities
        .filter((player) => selectedIds.includes(player.id))
        .map((player) => ({ ...player, isNew: false, initialRating: 1500 })),
      ...newPlayers,
    ]
  }, [identitiesQuery.data, newPlayers, selectedIds])

  const knownPlayers = [...(identitiesQuery.data ?? []), ...newPlayers]
  const labels = playerIdentityLabels(knownPlayers)
  const matchingPlayers = findPlayersWithName(knownPlayers, newPlayerName)

  const visiblePlayers = (identitiesQuery.data ?? []).filter(player =>
    labels.get(player.id)?.toLowerCase().includes(playerSearch.trim().toLowerCase()))
  const validPlayerCount = selectedPlayers.length >= 4 && selectedPlayers.length % 2 === 0
  const assignments = new Map<string, number>()
  for (const team of teams) {
    for (const id of team.poolPlayerIds) assignments.set(id, (assignments.get(id) ?? 0) + 1)
  }
  const missingPlayers = selectedPlayers.filter(player => !assignments.has(player.id))
  const duplicatePlayers = selectedPlayers.filter(player => (assignments.get(player.id) ?? 0) > 1)
  const validTeams = teams.length * 2 === selectedPlayers.length
    && !missingPlayers.length && !duplicatePlayers.length && teams.every(team => team.name.trim())

  function useMatchingPlayer(id: string) {
    if (!newPlayers.some(player => player.id === id)) {
      setSelectedIds(current => current.includes(id) ? current : [...current, id])
    }
    setNewPlayerName('')
  }

  const mutation = useMutation({
    mutationFn: ({ setupLater }: { setupLater: boolean }) => createLeagueWithSetup({
      name,
      seasonName,
      logoFile,
      players: setupLater ? [] : selectedPlayers,
      teams: setupLater ? [] : teams,
    }),
    onSuccess: async ({ league, logoWarning }, { setupLater }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['leagues'] }),
        queryClient.invalidateQueries({ queryKey: ['shared-player-identities'] }),
      ])
      const destination = setupLater
        ? `/leagues/${league.slug}/setup?section=members${logoWarning ? '&logoWarning=1' : ''}`
        : `/leagues/${league.slug}${logoWarning ? '?logoWarning=1' : ''}`
      navigate(destination, { replace: true })
    },
  })

  function addNewPlayer(allowMatchingName = false) {
    const trimmed = newPlayerName.trim()
    if (!trimmed || trimmed.length > 120 || !isValidStartingRating(newPlayerRating) || (!allowMatchingName && matchingPlayers.length)) return
    setNewPlayers((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        name: trimmed,
        isNew: true,
        initialRating: Number(newPlayerRating),
      },
    ])
    setNewPlayerName('')
    setNewPlayerRating('1500')
  }

  function submitLeagueDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (mutation.isPending || invalidLogo) return
    if (!name.trim() || !seasonName.trim()) {
      setShowNameErrors(true)
      const field = name.trim() ? seasonNameInput.current : leagueNameInput.current
      field?.focus()
      return
    }
    mutation.reset()
    const submitter = (event.nativeEvent as SubmitEvent).submitter
    if (submitter?.getAttribute('value') === 'setup-later') mutation.mutate({ setupLater: true })
    else setStep(2)
  }

  function prepareTeams() {
    if (!validPlayerCount) return
    const playerIds = selectedPlayers.map(player => player.id)
    setTeams(current => reconcileLeagueTeamDrafts(current, teamRoster, playerIds, index => ({
      key: crypto.randomUUID(),
      name: t('leagueCreate.defaultTeamName', { number: index + 1 }),
      color: TEAM_COLORS[index % TEAM_COLORS.length]!,
      poolPlayerIds: ['', ''],
    })))
    setTeamRoster(playerIds)
    setStep(3)
  }

  function submit() {
    if (validTeams && !invalidLogo && !mutation.isPending) mutation.mutate({ setupLater: false })
  }

  if (identitiesQuery.isLoading) return <LoadingState />
  if (identitiesQuery.error) return <ErrorState message={(identitiesQuery.error as Error).message} />

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t('leagueCreate.title')} subtitle={t('leagueCreate.subtitle')} />
      <ol className="mb-6 grid grid-cols-3 gap-2" aria-label={t('leagueCreate.progress')}>
        {[1, 2, 3].map((number) => (
          <li key={number} aria-current={step === number ? 'step' : undefined} className={`rounded-xl border px-3 py-2.5 text-center text-xs font-bold ${step === number ? 'border-[#34D399] bg-[#34D399] text-[#052E24]' : step > number ? 'border-[#34D399]/40 bg-[#19283D] text-[#34D399]' : 'border-[#2B3D58] bg-[#111C2E] text-[#B6C2D4]'}`}>
            {t(`leagueCreate.step${number}`)}
          </li>
        ))}
      </ol>

      <section className="rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5 shadow-xl sm:p-6">
        {step === 1 ? (
          <form noValidate onSubmit={submitLeagueDetails} className="space-y-4">
            <h2 ref={stepHeading} tabIndex={-1} className="sr-only">{t('leagueCreate.step1')}</h2>
            <div>
              <label htmlFor="league-create-name" className="block text-sm font-semibold text-[#F8FAFC]">{t('leagueCreate.leagueName')}</label>
              <input ref={leagueNameInput} id="league-create-name" value={name} disabled={mutation.isPending} required
                onChange={event => { setName(event.target.value); mutation.reset() }}
                aria-invalid={missingLeagueName ? true : undefined} aria-describedby={missingLeagueName ? 'league-create-name-error' : undefined}
                className={inputClass} />
              {missingLeagueName && <p id="league-create-name-error" role="alert" className="mt-1 text-sm text-[#F87171]">{t('leagueCreate.leagueNameRequired')}</p>}
            </div>
            <div>
              <label htmlFor="league-create-season" className="block text-sm font-semibold text-[#F8FAFC]">{t('leagueCreate.firstSeason')}</label>
              <input ref={seasonNameInput} id="league-create-season" value={seasonName} disabled={mutation.isPending} required
                onChange={event => { setSeasonName(event.target.value); mutation.reset() }}
                aria-invalid={missingSeasonName ? true : undefined} aria-describedby={missingSeasonName ? 'league-create-season-error' : undefined}
                className={inputClass} />
              {missingSeasonName && <p id="league-create-season-error" role="alert" className="mt-1 text-sm text-[#F87171]">{t('leagueCreate.seasonNameRequired')}</p>}
            </div>
            <LeagueLogoField file={logoFile} label={t('leagueCreate.logo')} disabled={mutation.isPending}
              onChange={file => { setLogoFile(file); mutation.reset() }} />
            <div className="grid gap-3 pt-2 sm:grid-cols-2">
              <Button type="submit" variant="primary" fullWidth disabled={!!invalidLogo || mutation.isPending}>
                {t('leagueCreate.addPlayersNow')}
              </Button>
              <Button type="submit" value="setup-later" variant="secondary" fullWidth disabled={!!invalidLogo || mutation.isPending}>
                {t(mutation.isPending ? 'leagueCreate.creating' : 'leagueCreate.createNow')}
              </Button>
            </div>
            <p className="text-sm text-[#B6C2D4]">{t('leagueCreate.setupLaterHint')}</p>
            {mutation.error && <ErrorState message={(mutation.error as Error).message} />}
          </form>
        ) : null}

        {step === 2 ? (
          <div>
            <h2 ref={stepHeading} tabIndex={-1} className="ds-section-title text-[#F8FAFC]">{t('leagueCreate.choosePlayers')}</h2>
            <p className="mt-1 text-sm text-[#B6C2D4]">{t('leagueCreate.choosePlayersHint')}</p>
            <label className="mt-4 block text-sm font-semibold text-[#F8FAFC]">
              {t('pool.searchLabel')}
              <input type="search" value={playerSearch} onChange={event => setPlayerSearch(event.target.value)} className={inputClass} />
            </label>
            {visiblePlayers.length === 0 && <p className="mt-2 text-sm text-[#B6C2D4]">{t('players.empty')}</p>}
            <div className="mt-2 grid max-h-64 grid-cols-1 gap-2 overflow-y-auto overscroll-contain p-1 sm:grid-cols-2">
              {visiblePlayers.map((player) => (
                <label key={player.id} className="ds-interactive flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-[#2B3D58] bg-[#0B1422] px-3 py-2 text-[#F8FAFC] hover:border-[#64748B]">
                  <input className="size-5 shrink-0 accent-[#34D399]" type="checkbox" checked={selectedIds.includes(player.id)} onChange={event => {
                    const checked = event.currentTarget.checked
                    setSelectedIds(current => checked ? [...current, player.id] : current.filter(id => id !== player.id))
                  }} />
                  <span className="min-w-0 text-sm font-semibold [overflow-wrap:anywhere]">{labels.get(player.id)}</span>
                </label>
              ))}
            </div>
            <div className="mt-5 rounded-2xl border border-[#2B3D58] bg-[#0B1422] p-4">
              <p className="text-sm font-bold text-[#F8FAFC]">{t('leagueCreate.addNewPlayer')}</p>
              <p className="mt-1 text-xs text-[#B6C2D4]">{t('pool.globalRatingHint')}</p>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-end">
                <label className="flex min-w-0 flex-col gap-1">
                  <span className="text-xs font-medium text-[#B6C2D4]">{t('players.name')}</span>
                  <input value={newPlayerName} aria-label={t('players.name')} maxLength={120} onChange={(event) => setNewPlayerName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addNewPlayer() } }} className="min-h-11 w-full min-w-0 rounded-xl border border-[#64748B] bg-[#111C2E] px-3 text-base text-[#F8FAFC] outline-none focus-visible:border-[#34D399] focus-visible:ring-2 focus-visible:ring-[#34D399]/35 sm:text-sm" />
                </label>
                <label className="flex w-full flex-col gap-1">
                  <span className="text-xs font-medium text-[#B6C2D4]">{t('pool.globalRatingLabel')}</span>
                  <input
                    type="number"
                    min={MIN_STARTING_RATING}
                    max={MAX_STARTING_RATING}
                    step={1}
                    value={newPlayerRating}
                    inputMode="numeric"
                    aria-invalid={!isValidStartingRating(newPlayerRating) || undefined}
                    aria-describedby={!isValidStartingRating(newPlayerRating) ? 'create-league-rating-error' : undefined}
                    onChange={(event) => setNewPlayerRating(event.target.value)}
                    onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addNewPlayer() } }}
                    className="min-h-11 w-full min-w-0 rounded-xl border border-[#64748B] bg-[#111C2E] px-3 text-base text-[#F8FAFC] outline-none focus-visible:border-[#34D399] focus-visible:ring-2 focus-visible:ring-[#34D399]/35 aria-invalid:border-[#F87171] sm:text-sm"
                  />
                </label>
                <Button type="button" variant="secondary" onClick={() => addNewPlayer(matchingPlayers.length > 0)} disabled={!newPlayerName.trim() || !isValidStartingRating(newPlayerRating)}>{t(matchingPlayers.length ? 'players.createDifferent' : 'common.add')}</Button>
              </div>
              {!isValidStartingRating(newPlayerRating) && <p id="create-league-rating-error" className="mt-1.5 text-xs text-[#F87171]">{t('pool.ratingInvalid')}</p>}
              <MatchingPlayers matches={matchingPlayers} labels={labels}
                actionLabel={id => t(selectedIds.includes(id) || newPlayers.some(player => player.id === id) ? 'players.alreadySelected' : 'pool.useExisting')}
                onUse={useMatchingPlayer} />
              {newPlayers.length > 0 && <ul className="mt-3 space-y-1.5">
                {newPlayers.map(player => (
                  <li key={player.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2B3D58] bg-[#111C2E] px-3 py-1 text-sm font-semibold text-[#F8FAFC]">
                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="min-w-0 [overflow-wrap:anywhere]">{labels.get(player.id)}</span>
                      <span className="rounded-md bg-[#19283D] px-2 py-0.5 text-xs font-medium text-[#B6C2D4]">{t('leagueCreate.newPlayerGlobalElo', { rating: player.initialRating })}</span>
                    </span>
                    <Button type="button" variant="tertiary" onClick={() => setNewPlayers(current => current.filter(item => item.id !== player.id))}
                      aria-label={t('leagueCreate.removePlayer', { name: labels.get(player.id) })}>{t('common.remove')}</Button>
                  </li>
                ))}
              </ul>}
            </div>
            <p role="status" className="mt-4 text-sm font-semibold text-[#34D399]">{t('leagueCreate.selectedCount', { count: selectedPlayers.length })}</p>
            {!validPlayerCount && <p className="mt-1 text-sm text-[#B6C2D4]">{t('leagueCreate.playerCountError')}</p>}
            <div className="mt-5 flex gap-3">
              <Button type="button" variant="secondary" fullWidth onClick={() => setStep(1)}>{t('common.back')}</Button>
              <Button type="button" variant="primary" fullWidth onClick={prepareTeams} disabled={!validPlayerCount}>{t('common.next')}</Button>
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div>
            <h2 ref={stepHeading} tabIndex={-1} className="ds-section-title text-[#F8FAFC]">{t('leagueCreate.formTeams')}</h2>
            <p className="mt-1 text-sm text-[#B6C2D4]">{t('leagueCreate.formTeamsHint')}</p>
            <div className="mt-5 space-y-4">
              {teams.map((team, teamIndex) => {
                const nameError = !team.name.trim()
                const nameId = `team-${team.key}-name`
                return (
                  <fieldset key={team.key} disabled={mutation.isPending} className="min-w-0 space-y-3 rounded-2xl border border-[#2B3D58] bg-[#0B1422] p-4">
                    <legend className="px-1 text-sm font-semibold text-[#34D399]">{t('leagueCreate.defaultTeamName', { number: teamIndex + 1 })}</legend>
                    <div>
                      <label htmlFor={nameId} className="block text-sm font-semibold text-[#F8FAFC]">{t('leagueCreate.teamName')}</label>
                      <input id={nameId} value={team.name} required
                        onChange={event => setTeams(current => current.map(item => item.key === team.key ? { ...item, name: event.target.value } : item))}
                        className={inputClass}
                        aria-invalid={nameError ? true : undefined} aria-describedby={nameError ? `${nameId}-error` : undefined} />
                      {nameError && <p id={`${nameId}-error`} className="mt-1 text-sm text-[#F87171]">{t('leagueCreate.teamNameError')}</p>}
                    </div>
                    <TeamColorField value={team.color} onChange={color => setTeams(current => current.map(item => item.key === team.key ? { ...item, color } : item))} />
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {team.poolPlayerIds.map((playerId, slot) => {
                        const label = t('leagueCreate.teamSlot', { team: teamIndex + 1, slot: slot + 1 })
                        const slotId = `team-${team.key}-player-${slot}`
                        const duplicate = (assignments.get(playerId) ?? 0) > 1
                        const unavailable = !selectedPlayers.some(player => player.id === playerId)
                        const error = duplicate || unavailable
                        return (
                          <div key={slot} className="min-w-0">
                            <label htmlFor={slotId} className="block text-sm font-semibold text-[#F8FAFC]">{label}</label>
                            <Select id={slotId} aria-label={label} value={unavailable ? '' : playerId}
                              aria-invalid={error ? true : undefined} aria-describedby={error ? `${slotId}-error` : undefined}
                              onValueChange={value => setTeams(current => current.map(item => item.key === team.key
                                ? { ...item, poolPlayerIds: slot === 0 ? [value, item.poolPlayerIds[1]] : [item.poolPlayerIds[0], value] }
                                : item))}
                              className="mt-1 aria-invalid:border-[#F87171] [&>span:first-child]:whitespace-normal [&>span:first-child]:[overflow-wrap:anywhere]">
                              <option value="" disabled>{t('personal.chooseName')}</option>
                              {selectedPlayers.map(player => <option key={player.id} value={player.id}>{labels.get(player.id)}</option>)}
                            </Select>
                            {error && <p id={`${slotId}-error`} className="mt-1 text-sm text-[#F87171]">{t(unavailable ? 'leagueCreate.playerUnavailable' : 'leagueCreate.duplicateSlot')}</p>}
                          </div>
                        )
                      })}
                    </div>
                  </fieldset>
                )
              })}
            </div>
            {(duplicatePlayers.length > 0 || missingPlayers.length > 0) && <div className="mt-4 space-y-1 rounded-xl border border-[#F87171]/40 bg-[#F87171]/10 px-3.5 py-2.5 text-sm text-red-100" role="status">
              {duplicatePlayers.length > 0 && <p>{t('leagueCreate.duplicateAssignments', { players: duplicatePlayers.map(player => labels.get(player.id)).join(', ') })}</p>}
              {missingPlayers.length > 0 && <p>{t('leagueCreate.missingAssignments', { players: missingPlayers.map(player => labels.get(player.id)).join(', ') })}</p>}
            </div>}
            {mutation.error ? <p className="mt-4 rounded-xl border border-[#F87171]/40 bg-[#F87171]/10 px-3.5 py-2.5 text-sm text-red-100" role="alert">{(mutation.error as Error).message}</p> : null}
            <div className="mt-5 flex gap-3">
              <Button type="button" variant="secondary" fullWidth onClick={() => setStep(2)} disabled={mutation.isPending}>{t('common.back')}</Button>
              <Button type="button" variant="primary" fullWidth onClick={submit} disabled={!validTeams || mutation.isPending}>{mutation.isPending ? t('leagueCreate.creating') : t('leagueCreate.create')}</Button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  )
}
