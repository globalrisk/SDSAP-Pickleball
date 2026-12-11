import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ErrorState, LoadingState, PageHeader, SetupBanner } from '../components/Layout'
import { createSharedPlayer, fetchSharedPlayerIdentities } from '../lib/leagueApi'
import { teamDuelPlayersQueryKey } from '../lib/teamDuelApi'

import { findPlayersWithName, playerIdentityLabels } from '../lib/playerIdentity'
import { MatchingPlayers } from '../components/MatchingPlayers'
import { Select } from '../components/Select'
import { useLeague } from '../context/LeagueContext'

const sharedPlayersQueryKey = ['shared-player-identities'] as const

export function PlayersPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { league, leagues } = useLeague()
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
      setName('')
      setSearch(playerName)
      setCreatedName(playerName)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: sharedPlayersQueryKey }),
        queryClient.invalidateQueries({ queryKey: teamDuelPlayersQueryKey }),
      ])
    },
  })
  const players = playersQuery.data ?? []
  const matchingNames = findPlayersWithName(players, name)
  const names = playerIdentityLabels(players.map(({ id, name }) => ({ id, name })))
  const visiblePlayers = players.filter((player) =>
    (!unassignedOnly || player.leagueNames.length === 0)
    && player.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  )

  function handleCreate(allowMatchingName = false) {
    const trimmedName = name.trim()
    if (!trimmedName || trimmedName.length > 120 || !playersQuery.isSuccess || createMutation.isPending || (!allowMatchingName && matchingNames.length)) return
    setCreatedName(null)
    createMutation.mutate(trimmedName)
  }

  function findInDirectory(id: string) {
    const player = players.find(item => item.id === id)
    if (!player) return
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
        <section className="rounded-2xl border border-green-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-green-950">{t('players.addTitle')}</h2>
          <p className="mt-1 text-sm text-gray-600">{t('players.addHelp')}</p>
          <form onSubmit={submitNewPlayer} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="flex-1 text-sm font-semibold text-gray-800">
              {t('players.name')}
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={120}
                required
                className="mt-1 min-h-11 w-full rounded-lg border border-green-200 px-3 text-base focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-700"
              />
            </label>
            <button type={matchingNames.length ? 'button' : 'submit'}
              onClick={matchingNames.length ? () => handleCreate(true) : undefined}
              disabled={!name.trim() || !playersQuery.isSuccess || createMutation.isPending} className="min-h-11 rounded-lg bg-green-700 px-5 py-2 font-semibold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50">
              {createMutation.isPending ? t('players.adding') : t(matchingNames.length ? 'players.createDifferent' : 'players.add')}
            </button>
          </form>
          <MatchingPlayers matches={matchingNames} labels={names} actionLabel={() => t('players.viewExisting')} onUse={findInDirectory} />
          {createdName ? (
            <p className="mt-3 text-sm font-semibold text-green-800" role="status">{t('players.created', { name: createdName })}</p>
          ) : null}
          {createMutation.error ? <div className="mt-3"><ErrorState message={(createMutation.error as Error).message} /></div> : null}
        </section>

        <section className="rounded-2xl border border-green-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-green-950">{t('players.directory')}</h2>
              <p className="text-sm text-gray-600">{t('players.directoryHelp')}</p>
            </div>
            <label className="min-w-0 w-full text-sm font-semibold text-gray-800 sm:w-auto">
              {t('players.search')}
              <input type="search" ref={directorySearch} value={search} onChange={(event) => setSearch(event.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-green-200 px-3 text-base focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-700" />
            </label>
          </div>
          <label className="mt-3 flex min-h-11 items-center gap-2 text-sm font-semibold text-green-900">
            <input type="checkbox" checked={unassignedOnly} onChange={(event) => setUnassignedOnly(event.target.checked)} className="size-5 shrink-0 accent-green-700" />
            {t('players.unassignedOnly')}
          </label>
          {playersQuery.isLoading ? <LoadingState /> : null}
          {playersQuery.error ? <div className="mt-4"><ErrorState message={(playersQuery.error as Error).message} /></div> : null}
          {playersQuery.isSuccess ? (
            <div className="mt-4 divide-y divide-green-100 border-t border-green-100">
              {visiblePlayers.map(player => {
                const eligible = leagues.filter(item => item.status === 'active' && !player.leagueIds?.includes(item.id))
                const target = eligible.find(item => item.id === membership?.leagueId)
                const adding = membership?.playerId === player.id
                return (
                  <div key={player.id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0 [overflow-wrap:anywhere] font-semibold text-gray-900">{names.get(player.id)}</span>
                      <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
                        {player.status === 'inactive' && <span className="rounded-full bg-gray-100 px-2 py-1 text-gray-700">{t('players.inactive')}</span>}
                        <span className={`max-w-full [overflow-wrap:anywhere] rounded-full px-2 py-1 ${player.leagueNames.length === 0 ? 'bg-amber-50 text-amber-900' : 'bg-green-50 text-green-900'}`}>
                          {player.leagueNames.length === 0 ? t('players.noLeague') : player.leagueNames.join(', ')}
                        </span>
                        {eligible.length === 1 && <Link
                          aria-label={t('players.addNamedToLeague', { name: names.get(player.id) })}
                          to={`/leagues/${eligible[0]!.slug}/setup?section=members&member=${encodeURIComponent(player.id)}`}
                          className="inline-flex min-h-11 items-center font-semibold text-green-800 underline"
                        >{t('players.addToLeague')}</Link>}
                        {eligible.length > 1 && <button type="button" aria-expanded={adding} aria-label={adding ? undefined : t('players.addNamedToLeague', { name: names.get(player.id) })} onClick={() => setMembership(adding ? null : {
                          playerId: player.id, leagueId: (eligible.find(item => item.id === league.id) ?? eligible[0]!).id,
                        })} className="min-h-11 font-semibold text-green-800 underline">{t(adding ? 'common.close' : 'players.addToLeague')}</button>}
                      </div>
                    </div>
                    {adding && eligible.length > 1 && <div className="mt-2 flex flex-wrap items-end gap-2 rounded-lg bg-green-50 p-3">
                      <label className="min-w-0 flex-[1_1_10rem] text-sm font-semibold">
                        {t('league.label')}
                        <Select value={target?.id ?? ''} onValueChange={leagueId => setMembership({ playerId: player.id, leagueId })} className="mt-1">
                          <option value="">{t('players.chooseLeague')}</option>
                          {eligible.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                        </Select>
                      </label>
                      {target && <Link
                        to={`/leagues/${target.slug}/setup?section=members&member=${encodeURIComponent(player.id)}`}
                        className="inline-flex min-h-11 items-center rounded-lg bg-green-700 px-3 text-sm font-semibold text-white"
                      >{t('common.continue')}</Link>}
                    </div>}
                  </div>
                )
              })}
              {visiblePlayers.length === 0 ? <p className="py-5 text-sm text-gray-600">{t('players.empty')}</p> : null}
            </div>
          ) : null}
        </section>
    </div>
  )
}
