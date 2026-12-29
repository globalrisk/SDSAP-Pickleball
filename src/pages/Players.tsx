import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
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
import { isValidStartingRating, MAX_STARTING_RATING, MIN_STARTING_RATING } from '../lib/ratings'
import { Button, ButtonLink, StatusBadge } from '../components/ui'

const sharedPlayersQueryKey = ['shared-player-identities'] as const
const fieldClass =
  'mt-1 min-h-11 w-full rounded-xl border border-[#64748B] bg-[#0B1422] px-3 text-base text-[#F8FAFC] placeholder:text-[#94A3B8] outline-none focus-visible:border-[#34D399] focus-visible:ring-2 focus-visible:ring-[#34D399]/35 aria-invalid:border-[#F87171] sm:text-sm'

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
  const [globalRating, setGlobalRating] = useState('1500')
  const [search, setSearch] = useState('')
  const [unassignedOnly, setUnassignedOnly] = useState(false)
  const [createdName, setCreatedName] = useState<string | null>(null)
  const playersQuery = useQuery({ queryKey: sharedPlayersQueryKey, queryFn: fetchSharedPlayerIdentities })
  const createMutation = useMutation({
    mutationFn: ({ name: playerName, rating }: { name: string; rating: number }) =>
      createSharedPlayer(playerName, rating),
    onSuccess: async (_, variables) => {
      setArchived(false)
      setUnassignedOnly(false)
      setName('')
      setGlobalRating('1500')
      setSearch(variables.name)
      setCreatedName(variables.name)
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
    if (!trimmedName || trimmedName.length > 120 || !isValidStartingRating(globalRating) || !playersQuery.isSuccess || createMutation.isPending || (!allowMatchingName && matchingNames.length)) return
    setCreatedName(null)
    createMutation.mutate({ name: trimmedName, rating: Number(globalRating) })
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

  const validRating = isValidStartingRating(globalRating)

  return (
    <div className="space-y-6">
        <SetupBanner />
        <PageHeader title={t('players.title')} />
        <section className="rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5 shadow-md">
          <h2 className="ds-section-title text-[#F8FAFC]">{t('players.addTitle')}</h2>
          <p className="mt-1 text-sm text-[#B6C2D4]">{t('pool.globalRatingHint')}</p>
          <form onSubmit={submitNewPlayer} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="flex-1 text-sm font-semibold text-[#F8FAFC]">
              {t('players.name')}
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={120}
                required
                className={fieldClass}
              />
            </label>
            <label className="flex w-full flex-col text-sm font-semibold text-[#F8FAFC] sm:w-44">
              {t('pool.globalRatingLabel')}
              <input
                type="number"
                min={MIN_STARTING_RATING}
                max={MAX_STARTING_RATING}
                step={1}
                value={globalRating}
                inputMode="numeric"
                aria-invalid={!validRating || undefined}
                aria-describedby={!validRating ? 'directory-rating-error' : undefined}
                onChange={(event) => setGlobalRating(event.target.value)}
                className={fieldClass}
                required
              />
              {!validRating && <span id="directory-rating-error" className="mt-1 text-xs font-normal text-[#F87171]">{t('pool.ratingInvalid')}</span>}
            </label>
            <Button
              type={matchingNames.length ? 'button' : 'submit'}
              variant="primary"
              onClick={matchingNames.length ? () => handleCreate(true) : undefined}
              disabled={!name.trim() || !validRating || !playersQuery.isSuccess || createMutation.isPending}
            >
              {createMutation.isPending ? t('players.adding') : t(matchingNames.length ? 'players.createDifferent' : 'players.add')}
            </Button>
          </form>
          <MatchingPlayers matches={matchingNames} labels={names} actionLabel={() => t('players.viewExisting')} onUse={findInDirectory} />
          {createdName ? (
            <p className="mt-3 text-sm font-semibold text-[#34D399]" role="status">{t('players.created', { name: createdName })}</p>
          ) : null}
          {createMutation.error ? <div className="mt-3"><ErrorState message={(createMutation.error as Error).message} /></div> : null}
        </section>

        <section className="rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5 shadow-md">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="ds-section-title text-[#F8FAFC]">{t('players.directory')}</h2>
            <label className="w-full min-w-0 text-sm font-semibold text-[#F8FAFC] sm:w-auto">
              {t('players.search')}
              <input type="search" ref={directorySearch} value={search} onChange={(event) => setSearch(event.target.value)} className={`${fieldClass} block`} />
            </label>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
              <input type="checkbox" checked={unassignedOnly} onChange={(event) => setUnassignedOnly(event.target.checked)} className="size-5 shrink-0 accent-[#34D399]" />
              {t('players.unassignedOnly')}
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
              <input type="checkbox" checked={archived} onChange={event => {
                setArchived(event.target.checked)
                setEditing('')
                setMembership(null)
                change.reset()
              }} disabled={change.isPending} className="size-5 accent-[#34D399]" />
              {t('directoryActions.archived')}
            </label>
          </div>
          {change.isSuccess && <p role="status" className="mt-2 text-sm font-semibold text-[#34D399]">
            {t(`directoryActions.${change.variables.action}Done`, { name: change.variables.player.name, keep: change.variables.keep?.name })}
          </p>}
          {playersQuery.isLoading ? <LoadingState /> : null}
          {playersQuery.error ? <div className="mt-4"><ErrorState message={(playersQuery.error as Error).message} /></div> : null}
          {playersQuery.isSuccess ? (
            <div className="mt-4 divide-y divide-[#2B3D58]/80 border-t border-[#2B3D58]">
              {visiblePlayers.map(player => {
                const eligible = archived ? [] : leagues.filter(item => item.status === 'active' && !player.leagueIds?.includes(item.id))
                const target = eligible.find(item => item.id === membership?.leagueId)
                const adding = membership?.playerId === player.id
                return (
                  <div key={player.id} className="py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <PlayerAvatar name={player.name} avatarUrl={player.avatarUrl} size="sm" />
                        <span className="min-w-0 font-semibold text-[#F8FAFC] [overflow-wrap:anywhere]">{names.get(player.id)}</span>
                      </span>
                      <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
                        {player.status === 'inactive' && <StatusBadge tone="neutral">{t('players.inactive')}</StatusBadge>}
                        <StatusBadge tone={player.leagueNames.length === 0 ? 'warning' : 'success'} className="max-w-full [overflow-wrap:anywhere]">
                          {player.leagueNames.length === 0 ? t('players.noLeague') : player.leagueNames.join(', ')}
                        </StatusBadge>
                        <Button
                          type="button"
                          variant="secondary"
                          aria-expanded={editing === player.id}
                          disabled={change.isPending}
                          aria-label={t('directoryActions.manageNamed', { name: names.get(player.id) })}
                          onClick={() => {
                            change.reset()
                            setMembership(null)
                            setEditing(editing === player.id ? '' : player.id)
                            setKeepId('')
                          }}
                        >
                          {t(editing === player.id ? 'common.close' : 'directoryActions.manage')}
                        </Button>
                        {eligible.length === 1 && <ButtonLink
                          variant="tertiary"
                          aria-label={t('players.addNamedToLeague', { name: names.get(player.id) })}
                          to={`/leagues/${eligible[0]!.slug}/setup?section=members&member=${encodeURIComponent(player.id)}`}
                        >{t('players.addToLeague')}</ButtonLink>}
                        {eligible.length > 1 && <Button
                          type="button"
                          variant="tertiary"
                          aria-expanded={adding}
                          aria-label={adding ? undefined : t('players.addNamedToLeague', { name: names.get(player.id) })}
                          onClick={() => setMembership(adding ? null : {
                            playerId: player.id, leagueId: (eligible.find(item => item.id === league.id) ?? eligible[0]!).id,
                          })}
                        >{t(adding ? 'common.close' : 'players.addToLeague')}</Button>}
                      </div>
                    </div>
                    {editing === player.id && <fieldset disabled={change.isPending}
                      className="mt-3 min-w-0 space-y-3 rounded-2xl border border-[#2B3D58] bg-[#0B1422] p-4 text-sm">
                      <legend className="px-1 font-semibold text-[#B6C2D4]">#{player.id.slice(0, 8)}</legend>
                      {archived ? <Button type="button" variant="primary"
                        onClick={() => applyAction(player, 'restore')}>{t('directoryActions.restore')}</Button> : <>
                        <p className="text-[#B6C2D4]">{t('directoryActions.help')}</p>
                        {candidates.length > 0 && <div className="flex flex-wrap items-end gap-2">
                          <label className="min-w-0 flex-[1_1_14rem] font-semibold text-[#F8FAFC]">{t('directoryActions.keep')}
                            <Select className="mt-1" value={destination?.id ?? ''} onValueChange={setKeepId}>
                              <option value="">{t('directoryActions.choose')}</option>
                              {candidates.map(item => <option key={item.id} value={item.id}>{names.get(item.id)}</option>)}
                            </Select>
                          </label>
                          <Button type="button" variant="primary" disabled={!destination} onClick={() => applyAction(player, 'merge')}>
                            {t('directoryActions.merge')}
                          </Button>
                        </div>}
                        <div className="flex flex-wrap gap-2 border-t border-[#2B3D58] pt-3">
                          <Button type="button" variant="secondary"
                            onClick={() => applyAction(player, 'archive')}>{t('directoryActions.archive')}</Button>
                          <Button type="button" variant="danger"
                            onClick={() => applyAction(player, 'delete')}>{t('directoryActions.delete')}</Button>
                        </div>
                      </>}
                      {change.isError && <p role="alert" className="font-semibold text-[#F87171]">
                        {t(`directoryActions.${change.error.message}`, { defaultValue: t('directoryActions.failed') })}
                      </p>}
                    </fieldset>}
                    {adding && eligible.length > 1 && <div className="mt-2.5 flex flex-wrap items-end gap-2.5 rounded-2xl border border-[#34D399]/35 bg-[#19283D] p-3.5">
                      <label className="min-w-0 flex-[1_1_10rem] text-sm font-semibold text-[#F8FAFC]">
                        {t('league.label')}
                        <Select value={target?.id ?? ''} onValueChange={leagueId => setMembership({ playerId: player.id, leagueId })} className="mt-1">
                          <option value="">{t('players.chooseLeague')}</option>
                          {eligible.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                        </Select>
                      </label>
                      {target && <ButtonLink
                        variant="primary"
                        to={`/leagues/${target.slug}/setup?section=members&member=${encodeURIComponent(player.id)}`}
                      >{t('common.continue')}</ButtonLink>}
                    </div>}
                  </div>
                )
              })}
              {visiblePlayers.length === 0 ? <p className="py-5 text-sm text-[#B6C2D4]">{t('players.empty')}</p> : null}
            </div>
          ) : null}
        </section>
    </div>
  )
}
