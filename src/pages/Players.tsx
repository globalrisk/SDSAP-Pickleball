import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ErrorState, LoadingState, PageHeader, SetupBanner } from '../components/Layout'
import { useConfirm } from '../lib/confirmation'
import { createSharedPlayer, fetchSharedPlayerIdentities, manageDirectoryPlayer, type DirectoryAction, type SharedPlayerIdentity } from '../lib/leagueApi'
import { teamDuelPlayersQueryKey } from '../lib/teamDuelApi'

import { findPlayersWithName, playerIdentityLabels } from '../lib/playerIdentity'
import { MatchingPlayers } from '../components/MatchingPlayers'
import { PlayerAvatar } from '../components/PlayerAvatar'
import { Select } from '../components/Select'
import { useLeague } from '../context/LeagueContext'

const sharedPlayersQueryKey = ['shared-player-identities'] as const

export function PlayersPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { league, leagues } = useLeague()
  const confirm = useConfirm()
  const [params] = useSearchParams()
  const archivedId = params.get('archived')
  const [archived, setArchived] = useState(Boolean(archivedId))
  const [editing, setEditing] = useState(archivedId ?? '')
  const [keepId, setKeepId] = useState('')
  const [membership, setMembership] = useState<{ playerId: string; leagueId: string } | null>(null)
  const directorySearch = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [search, setSearch] = useState('')
  const [unassignedOnly, setUnassignedOnly] = useState(false)
  const [createdName, setCreatedName] = useState<string | null>(null)
  const playersQuery = useQuery({ queryKey: sharedPlayersQueryKey, queryFn: fetchSharedPlayerIdentities })
  const createMutation = useMutation({
    mutationFn: createSharedPlayer,
    onSuccess: async (_, playerName) => {
      setArchived(false)
      setUnassignedOnly(false)
      setName('')
      setSearch(playerName)
      setCreatedName(playerName)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: sharedPlayersQueryKey }),
        queryClient.invalidateQueries({ queryKey: teamDuelPlayersQueryKey }),
      ])
    },
  })
  const change = useMutation({
    mutationFn: manageDirectoryPlayer,
    onSuccess: async () => {
      setCreatedName(null)
      setEditing('')
      setMembership(null)
      setKeepId('')
      await queryClient.invalidateQueries()
      directorySearch.current?.focus()
    },
  })
  const players = playersQuery.data ?? []
  const matchingNames = findPlayersWithName(players, name)
  const names = playerIdentityLabels(players)
  const visiblePlayers = players.filter((player) =>
    (player.status === 'archived') === archived
    && (!unassignedOnly || player.leagueNames.length === 0)
    && player.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  )

  const selectedIndex = visiblePlayers.findIndex(player => player.id === archivedId)
  if (archived && selectedIndex > 0) visiblePlayers.unshift(...visiblePlayers.splice(selectedIndex, 1))

  const candidates = players.filter(player => player.id !== editing && player.status !== 'archived')
  const destination = candidates.find(player => player.id === keepId)

  async function applyAction(player: SharedPlayerIdentity, action: DirectoryAction) {
    const keep = action === 'merge' ? destination : undefined
    if (change.isPending || (action === 'merge' && !keep)) return
    const label = t(`directoryActions.${action}`)
    if (await confirm(t(`directoryActions.${action}Confirm`, {
      name: names.get(player.id), keep: keep && names.get(keep.id),
    }), { title: label, confirmLabel: label, tone: action === 'restore' ? 'default' : 'danger' })) {
      change.mutate({ player, action, keep })
    }
  }

  function handleCreate(allowMatchingName = false) {
    const trimmedName = name.trim()
    if (!trimmedName || trimmedName.length > 120 || !playersQuery.isSuccess || createMutation.isPending || (!allowMatchingName && matchingNames.length)) return
    setCreatedName(null)
    createMutation.mutate(trimmedName)
  }

  function findInDirectory(id: string) {
    const player = players.find(item => item.id === id)
    if (!player) return
    setArchived(player.status === 'archived')
    setSearch(player.name)
    setUnassignedOnly(false)
    setName('')
    directorySearch.current?.focus()
  }

  function submitNewPlayer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    handleCreate()
  }

  return (
    <div className="space-y-6">
        <SetupBanner />
        <PageHeader title={t('players.title')} subtitle={t('players.subtitle')} />
        <section className="rounded-2xl border border-slate-700/80 bg-[#0b111e] p-5 shadow-md">
          <h2 className="text-lg font-bold text-white">{t('players.addTitle')}</h2>
          <p className="mt-1 text-sm text-slate-400">{t('players.addHelp')}</p>
          <form onSubmit={submitNewPlayer} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="flex-1 text-sm font-semibold text-slate-200">
              {t('players.name')}
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={120}
                required
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-700 bg-[#070a12] px-3 text-base text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </label>
            <button type={matchingNames.length ? 'button' : 'submit'}
              onClick={matchingNames.length ? () => handleCreate(true) : undefined}
              disabled={!name.trim() || !playersQuery.isSuccess || createMutation.isPending} className="min-h-11 rounded-lg bg-emerald-600 px-5 py-2 font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50">
              {createMutation.isPending ? t('players.adding') : t(matchingNames.length ? 'players.createDifferent' : 'players.add')}
            </button>
          </form>
          <MatchingPlayers matches={matchingNames} labels={names} actionLabel={() => t('players.viewExisting')} onUse={findInDirectory} />
          {createdName ? (
            <p className="mt-3 text-sm font-semibold text-emerald-300" role="status">{t('players.created', { name: createdName })}</p>
          ) : null}
          {createMutation.error ? <div className="mt-3"><ErrorState message={(createMutation.error as Error).message} /></div> : null}
        </section>

        <section className="rounded-2xl border border-slate-700/80 bg-[#0b111e] p-5 shadow-md">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-white">{t('players.directory')}</h2>
              <p className="text-sm text-slate-400">{t('players.directoryHelp')}</p>
            </div>
            <label className="min-w-0 w-full text-sm font-semibold text-slate-200 sm:w-auto">
              {t('players.search')}
              <input type="search" ref={directorySearch} value={search} onChange={(event) => setSearch(event.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-slate-700 bg-[#070a12] px-3 text-base text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400" />
            </label>
          </div>
          <label className="mt-3 flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-200">
            <input type="checkbox" checked={unassignedOnly} onChange={(event) => setUnassignedOnly(event.target.checked)} className="size-5 shrink-0 accent-emerald-500" />
            {t('players.unassignedOnly')}
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-200">
            <input type="checkbox" checked={archived} onChange={event => {
              setArchived(event.target.checked)
              setEditing('')
              setMembership(null)
              change.reset()
            }} disabled={change.isPending} className="size-5 accent-emerald-500" />
            {t('directoryActions.archived')}
          </label>
          {change.isSuccess && <p role="status" className="text-sm font-semibold text-emerald-300">
            {t(`directoryActions.${change.variables.action}Done`, { name: change.variables.player.name, keep: change.variables.keep?.name })}
          </p>}
          {playersQuery.isLoading ? <LoadingState /> : null}
          {playersQuery.error ? <div className="mt-4"><ErrorState message={(playersQuery.error as Error).message} /></div> : null}
          {playersQuery.isSuccess ? (
            <div className="mt-4 divide-y divide-slate-800/80 border-t border-slate-800">
              {visiblePlayers.map(player => {
                const eligible = archived ? [] : leagues.filter(item => item.status === 'active' && !player.leagueIds?.includes(item.id))
                const target = eligible.find(item => item.id === membership?.leagueId)
                const adding = membership?.playerId === player.id
                return (
                  <div key={player.id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <PlayerAvatar name={player.name} avatarUrl={player.avatarUrl} size="sm" />
                        <span className="min-w-0 [overflow-wrap:anywhere] font-semibold text-slate-100">{names.get(player.id)}</span>
                      </span>
                      <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
                        {player.status === 'inactive' && <span className="rounded-full border border-slate-700 bg-slate-800/80 px-2 py-1 text-slate-300">{t('players.inactive')}</span>}
                        <span className={`max-w-full [overflow-wrap:anywhere] rounded-full px-2 py-1 ${player.leagueNames.length === 0 ? 'border border-amber-400/35 bg-amber-950/45 text-amber-200' : 'border border-emerald-400/30 bg-emerald-950/45 text-emerald-200'}`}>
                          {player.leagueNames.length === 0 ? t('players.noLeague') : player.leagueNames.join(', ')}
                        </span>
                        <button type="button" aria-expanded={editing === player.id} disabled={change.isPending}
                          aria-label={t('directoryActions.manageNamed', { name: names.get(player.id) })}
                          className="min-h-11 rounded-lg border border-slate-700 bg-slate-900 px-3 font-semibold text-slate-200 hover:bg-slate-800 hover:text-white"
                          onClick={() => {
                            change.reset()
                            setMembership(null)
                            setEditing(editing === player.id ? '' : player.id)
                            setKeepId('')
                          }}>{t(editing === player.id ? 'common.close' : 'directoryActions.manage')}</button>
                        {eligible.length === 1 && <Link
                          aria-label={t('players.addNamedToLeague', { name: names.get(player.id) })}
                          to={`/leagues/${eligible[0]!.slug}/setup?section=members&member=${encodeURIComponent(player.id)}`}
                          className="inline-flex min-h-11 items-center font-semibold text-emerald-300 underline hover:text-emerald-200"
                        >{t('players.addToLeague')}</Link>}
                        {eligible.length > 1 && <button type="button" aria-expanded={adding} aria-label={adding ? undefined : t('players.addNamedToLeague', { name: names.get(player.id) })} onClick={() => setMembership(adding ? null : {
                          playerId: player.id, leagueId: (eligible.find(item => item.id === league.id) ?? eligible[0]!).id,
                        })} className="min-h-11 font-semibold text-emerald-300 underline hover:text-emerald-200">{t(adding ? 'common.close' : 'players.addToLeague')}</button>}
                      </div>
                    </div>
                    {editing === player.id && <fieldset disabled={change.isPending}
                      className="mt-3 min-w-0 space-y-3 rounded-xl border border-slate-800 bg-[#070a12]/80 p-3 text-sm">
                      <legend className="px-1 font-semibold text-slate-300">#{player.id.slice(0, 8)}</legend>
                      {archived ? <button type="button" className="min-h-11 font-semibold text-emerald-300"
                        onClick={() => applyAction(player, 'restore')}>{t('directoryActions.restore')}</button> : <>
                        <p className="text-slate-300">{t('directoryActions.help')}</p>
                        <div className="flex flex-wrap gap-2">
                          <button type="button" className="min-h-11 rounded-lg border border-slate-700 bg-slate-900 px-3 font-semibold text-slate-200 hover:bg-slate-800"
                            onClick={() => applyAction(player, 'archive')}>{t('directoryActions.archive')}</button>
                          <button type="button" className="min-h-11 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 font-semibold text-rose-200 hover:bg-rose-900/50"
                            onClick={() => applyAction(player, 'delete')}>{t('directoryActions.delete')}</button>
                        </div>
                        {candidates.length > 0 && <div className="flex flex-wrap items-end gap-2 border-t border-slate-800 pt-3">
                          <label className="min-w-0 flex-[1_1_14rem] font-semibold text-slate-200">{t('directoryActions.keep')}
                            <Select className="mt-1" value={destination?.id ?? ''} onValueChange={setKeepId}>
                              <option value="">{t('directoryActions.choose')}</option>
                              {candidates.map(item => <option key={item.id} value={item.id}>{names.get(item.id)}</option>)}
                            </Select>
                          </label>
                          <button type="button" disabled={!destination} onClick={() => applyAction(player, 'merge')}
                            className="min-h-11 rounded-lg bg-emerald-600 px-3 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50">
                            {t('directoryActions.merge')}
                          </button>
                        </div>}
                      </>}
                      {change.isError && <p role="alert" className="font-semibold text-rose-400">
                        {t(`directoryActions.${change.error.message}`, { defaultValue: t('directoryActions.failed') })}
                      </p>}
                    </fieldset>}
                    {adding && eligible.length > 1 && <div className="mt-2 flex flex-wrap items-end gap-2 rounded-lg border border-emerald-400/25 bg-emerald-950/30 p-3">
                      <label className="min-w-0 flex-[1_1_10rem] text-sm font-semibold text-slate-200">
                        {t('league.label')}
                        <Select value={target?.id ?? ''} onValueChange={leagueId => setMembership({ playerId: player.id, leagueId })} className="mt-1">
                          <option value="">{t('players.chooseLeague')}</option>
                          {eligible.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                        </Select>
                      </label>
                      {target && <Link
                        to={`/leagues/${target.slug}/setup?section=members&member=${encodeURIComponent(player.id)}`}
                        className="inline-flex min-h-11 items-center rounded-lg bg-emerald-600 px-3 text-sm font-semibold text-white hover:bg-emerald-500"
                      >{t('common.continue')}</Link>}
                    </div>}
                  </div>
                )
              })}
              {visiblePlayers.length === 0 ? <p className="py-5 text-sm text-slate-400">{t('players.empty')}</p> : null}
            </div>
          ) : null}
        </section>
    </div>
  )
}
