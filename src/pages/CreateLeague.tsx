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

const TEAM_COLORS = [...DEFAULT_TEAM_COLORS, '#eab308', '#22c55e', '#a855f7', '#ec4899', '#14b8a6', '#ef4444']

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
    if (!trimmed || trimmed.length > 120 || (!allowMatchingName && matchingPlayers.length)) return
    setNewPlayers((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        name: trimmed,
        isNew: true,
        initialRating: 1500,
      },
    ])
    setNewPlayerName('')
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
          <li key={number} aria-current={step === number ? 'step' : undefined} className={`rounded-xl px-3 py-2 text-center text-xs font-bold ${step === number ? 'bg-emerald-600 text-white' : step > number ? 'border border-emerald-400/35 bg-emerald-950/50 text-emerald-200' : 'border border-slate-800 bg-[#0b111e] text-slate-400'}`}>
            {t(`leagueCreate.step${number}`)}
          </li>
        ))}
      </ol>

      <section className="rounded-2xl border border-slate-700/80 bg-[#0b111e] p-5 shadow-xl sm:p-6">
        {step === 1 ? (
          <form noValidate onSubmit={submitLeagueDetails} className="space-y-4">
            <h2 ref={stepHeading} tabIndex={-1} className="sr-only">{t('leagueCreate.step1')}</h2>
            <div>
              <label htmlFor="league-create-name" className="block text-sm font-semibold text-slate-200">{t('leagueCreate.leagueName')}</label>
              <input ref={leagueNameInput} id="league-create-name" value={name} disabled={mutation.isPending} required
                onChange={event => { setName(event.target.value); mutation.reset() }}
                aria-invalid={missingLeagueName ? true : undefined} aria-describedby={missingLeagueName ? 'league-create-name-error' : undefined}
                className="mt-1 min-h-11 w-full rounded-xl border border-slate-700 bg-[#070a12] px-3 text-white aria-invalid:border-rose-500" />
              {missingLeagueName && <p id="league-create-name-error" role="alert" className="mt-1 text-sm text-rose-400">{t('leagueCreate.leagueNameRequired')}</p>}
            </div>
            <div>
              <label htmlFor="league-create-season" className="block text-sm font-semibold text-slate-200">{t('leagueCreate.firstSeason')}</label>
              <input ref={seasonNameInput} id="league-create-season" value={seasonName} disabled={mutation.isPending} required
                onChange={event => { setSeasonName(event.target.value); mutation.reset() }}
                aria-invalid={missingSeasonName ? true : undefined} aria-describedby={missingSeasonName ? 'league-create-season-error' : undefined}
                className="mt-1 min-h-11 w-full rounded-xl border border-slate-700 bg-[#070a12] px-3 text-white aria-invalid:border-rose-500" />
              {missingSeasonName && <p id="league-create-season-error" role="alert" className="mt-1 text-sm text-rose-400">{t('leagueCreate.seasonNameRequired')}</p>}
            </div>
            <LeagueLogoField file={logoFile} label={t('leagueCreate.logo')} disabled={mutation.isPending}
              onChange={file => { setLogoFile(file); mutation.reset() }} />
            <div className="grid gap-3 sm:grid-cols-2">
              <button type="submit" disabled={!!invalidLogo || mutation.isPending}
                className="min-h-11 rounded-xl bg-emerald-600 px-3 py-2 font-bold text-white hover:bg-emerald-500 disabled:opacity-50">
                {t('leagueCreate.addPlayersNow')}
              </button>
              <button type="submit" value="setup-later" disabled={!!invalidLogo || mutation.isPending}
                className="min-h-11 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-bold text-emerald-300 hover:bg-slate-800 disabled:opacity-50">
                {t(mutation.isPending ? 'leagueCreate.creating' : 'leagueCreate.createNow')}
              </button>
            </div>
            <p className="text-sm text-slate-400">{t('leagueCreate.setupLaterHint')}</p>
            {mutation.error && <ErrorState message={(mutation.error as Error).message} />}
          </form>
        ) : null}

        {step === 2 ? (
          <div>
            <h2 ref={stepHeading} tabIndex={-1} className="text-lg font-bold text-white">{t('leagueCreate.choosePlayers')}</h2>
            <p className="mt-1 text-sm text-slate-400">{t('leagueCreate.choosePlayersHint')}</p>
            <label className="mt-4 block text-sm font-semibold text-slate-200">
              {t('pool.searchLabel')}
              <input type="search" value={playerSearch} onChange={event => setPlayerSearch(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-700 bg-[#070a12] px-3 text-white" />
            </label>
            {visiblePlayers.length === 0 && <p className="mt-2 text-sm text-slate-400">{t('players.empty')}</p>}
            <div className="mt-2 grid max-h-64 grid-cols-1 gap-2 overflow-y-auto overscroll-contain p-1 sm:grid-cols-2">
              {visiblePlayers.map((player) => (
                <label key={player.id} className="flex min-h-11 items-center gap-3 rounded-xl border border-slate-800 bg-[#070a12]/80 px-3 py-2 text-slate-100">
                  <input className="size-5 shrink-0 accent-emerald-500" type="checkbox" checked={selectedIds.includes(player.id)} onChange={event => {
                    const checked = event.currentTarget.checked
                    setSelectedIds(current => checked ? [...current, player.id] : current.filter(id => id !== player.id))
                  }} />
                  <span className="min-w-0 text-sm font-semibold [overflow-wrap:anywhere]">{labels.get(player.id)}</span>
                </label>
              ))}
            </div>
            <div className="mt-5 rounded-xl border border-slate-800 bg-[#070a12]/80 p-4">
              <p className="text-sm font-bold text-white">{t('leagueCreate.addNewPlayer')}</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                <input value={newPlayerName} aria-label={t('players.name')} maxLength={120} onChange={(event) => setNewPlayerName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addNewPlayer() } }} className="min-h-11 w-full min-w-0 rounded-xl border border-slate-700 bg-[#0b111e] px-3 text-white" />
                <button type="button" onClick={() => addNewPlayer(matchingPlayers.length > 0)} disabled={!newPlayerName.trim()} className="min-h-11 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50">{t(matchingPlayers.length ? 'players.createDifferent' : 'common.add')}</button>
              </div>
              <MatchingPlayers matches={matchingPlayers} labels={labels}
                actionLabel={id => t(selectedIds.includes(id) || newPlayers.some(player => player.id === id) ? 'players.alreadySelected' : 'pool.useExisting')}
                onUse={useMatchingPlayer} />
              {newPlayers.length > 0 && <ul className="mt-3 space-y-1">
                {newPlayers.map(player => (
                  <li key={player.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0b111e] px-3 text-sm font-semibold text-slate-100">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{labels.get(player.id)}</span>
                    <button type="button" onClick={() => setNewPlayers(current => current.filter(item => item.id !== player.id))}
                      className="min-h-11 shrink-0 px-2 text-emerald-300 underline hover:text-emerald-200"
                      aria-label={t('leagueCreate.removePlayer', { name: labels.get(player.id) })}>{t('common.remove')}</button>
                  </li>
                ))}
              </ul>}
            </div>
            <p role="status" className="mt-4 text-sm font-semibold text-emerald-300">{t('leagueCreate.selectedCount', { count: selectedPlayers.length })}</p>
            {!validPlayerCount && <p className="mt-1 text-sm text-slate-400">{t('leagueCreate.playerCountError')}</p>}
            <div className="mt-5 flex gap-3"><button type="button" onClick={() => setStep(1)} className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 font-bold text-slate-200 hover:bg-slate-800">{t('common.back')}</button><button type="button" onClick={prepareTeams} disabled={!validPlayerCount} className="min-h-11 min-w-0 flex-1 rounded-xl bg-emerald-600 font-bold text-white hover:bg-emerald-500 disabled:opacity-50">{t('common.next')}</button></div>
          </div>
        ) : null}

        {step === 3 ? (
          <div>
            <h2 ref={stepHeading} tabIndex={-1} className="text-lg font-bold text-white">{t('leagueCreate.formTeams')}</h2>
            <p className="mt-1 text-sm text-slate-400">{t('leagueCreate.formTeamsHint')}</p>
            <div className="mt-5 space-y-4">
              {teams.map((team, teamIndex) => {
                const nameError = !team.name.trim()
                const nameId = `team-${team.key}-name`
                return (
                  <fieldset key={team.key} disabled={mutation.isPending} className="min-w-0 space-y-3 rounded-xl border border-slate-800 bg-[#070a12]/70 p-4">
                    <legend className="px-1 text-sm font-semibold text-emerald-300">{t('leagueCreate.defaultTeamName', { number: teamIndex + 1 })}</legend>
                    <div>
                      <label htmlFor={nameId} className="block text-sm font-semibold text-slate-200">{t('leagueCreate.teamName')}</label>
                      <input id={nameId} value={team.name} required
                        onChange={event => setTeams(current => current.map(item => item.key === team.key ? { ...item, name: event.target.value } : item))}
                        className="mt-1 min-h-11 w-full min-w-0 rounded-xl border border-slate-700 bg-[#0b111e] px-3 text-white aria-invalid:border-rose-500"
                        aria-invalid={nameError ? true : undefined} aria-describedby={nameError ? `${nameId}-error` : undefined} />
                      {nameError && <p id={`${nameId}-error`} className="mt-1 text-sm text-rose-400">{t('leagueCreate.teamNameError')}</p>}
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
                            <label htmlFor={slotId} className="block text-sm font-semibold text-slate-200">{label}</label>
                            <Select id={slotId} aria-label={label} value={unavailable ? '' : playerId}
                              aria-invalid={error ? true : undefined} aria-describedby={error ? `${slotId}-error` : undefined}
                              onValueChange={value => setTeams(current => current.map(item => item.key === team.key
                                ? { ...item, poolPlayerIds: slot === 0 ? [value, item.poolPlayerIds[1]] : [item.poolPlayerIds[0], value] }
                                : item))}
                              className="mt-1 aria-invalid:border-rose-500 [&>span:first-child]:whitespace-normal [&>span:first-child]:[overflow-wrap:anywhere]">
                              <option value="" disabled>{t('personal.chooseName')}</option>
                              {selectedPlayers.map(player => <option key={player.id} value={player.id}>{labels.get(player.id)}</option>)}
                            </Select>
                            {error && <p id={`${slotId}-error`} className="mt-1 text-sm text-rose-400">{t(unavailable ? 'leagueCreate.playerUnavailable' : 'leagueCreate.duplicateSlot')}</p>}
                          </div>
                        )
                      })}
                    </div>
                  </fieldset>
                )
              })}
            </div>
            {(duplicatePlayers.length > 0 || missingPlayers.length > 0) && <div className="mt-4 space-y-1 rounded-xl border border-rose-500/40 bg-rose-950/45 px-3 py-2 text-sm text-rose-200" role="status">
              {duplicatePlayers.length > 0 && <p>{t('leagueCreate.duplicateAssignments', { players: duplicatePlayers.map(player => labels.get(player.id)).join(', ') })}</p>}
              {missingPlayers.length > 0 && <p>{t('leagueCreate.missingAssignments', { players: missingPlayers.map(player => labels.get(player.id)).join(', ') })}</p>}
            </div>}
            {mutation.error ? <p className="mt-4 rounded-xl border border-rose-500/40 bg-rose-950/45 px-3 py-2 text-sm text-rose-200" role="alert">{(mutation.error as Error).message}</p> : null}
            <div className="mt-5 flex gap-3"><button type="button" onClick={() => setStep(2)} disabled={mutation.isPending} className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 font-bold text-slate-200 hover:bg-slate-800">{t('common.back')}</button><button type="button" onClick={submit} disabled={!validTeams || mutation.isPending} className="min-h-11 min-w-0 flex-1 rounded-xl bg-emerald-600 px-3 font-bold text-white hover:bg-emerald-500 disabled:opacity-60">{mutation.isPending ? t('leagueCreate.creating') : t('leagueCreate.create')}</button></div>
          </div>
        ) : null}
      </section>
    </div>
  )
}
