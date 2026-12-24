import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { usePlayerPool } from '../hooks/usePlayerPool'
import { useAuth } from '../context/AuthContext'
import { betErrorMessage, fetchPlayerAccountDirectory, fetchPlayerAccounts, linkPlayerAccount, unlinkPlayerAccount } from '../lib/betsApi'
import { useConfirm } from '../lib/confirmation'
import { Select } from './Select'
import { ErrorState } from './Layout'
import { playerIdentityLabels } from '../lib/playerIdentity'
import { PlayerPasswordReset } from './PlayerPasswordReset'
import { Button, Card, TextInput } from './ui'

export function PlayerAccountLinks() {
  const { t } = useTranslation()
  const { league } = useLeague()
  const { user, isAdmin } = useAuth()
  const pool = usePlayerPool()
  const client = useQueryClient()
  const confirm = useConfirm()
  const [playerId, setPlayerId] = useState('')
  const [email, setEmail] = useState('')
  const [linkedSearch, setLinkedSearch] = useState('')
  const [playerSearch, setPlayerSearch] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [offset, setOffset] = useState(0)
  const [showLinkForm, setShowLinkForm] = useState(false)
  const [directoryOpen, setDirectoryOpen] = useState(false)
  const linkTrigger = useRef<HTMLButtonElement>(null)
  const playerQueryInput = useRef<HTMLInputElement>(null)
  const [invalidEmail, setInvalidEmail] = useState(false)
  useEffect(() => {
    if (showLinkForm) playerQueryInput.current?.focus()
  }, [showLinkForm])

  function closeLinkForm() {
    setShowLinkForm(false)
    linkTrigger.current?.focus()
  }
  const accounts = useQuery({ queryKey: ['player-account-links', league.id, user?.id], queryFn: () => fetchPlayerAccounts(league.id), enabled: isAdmin })
  const directory = useQuery({ queryKey: ['player-account-directory', user?.id, search, offset], queryFn: () => fetchPlayerAccountDirectory(search, offset), enabled: isAdmin && directoryOpen })
  const refreshAccounts = () => Promise.all(['player-account-links', 'player-account', 'player-account-directory', 'bets'].map(key => client.invalidateQueries({ queryKey: [key] })))
  const players = pool.data ?? []
  const playerLabels = playerIdentityLabels(players)
  const unlinkedPlayers = players.filter(player => !accounts.data?.some(account => account.player_id === player.id))
  const normalizedPlayerSearch = playerSearch.trim().toLowerCase()
  const normalizedLinkedSearch = linkedSearch.trim().toLowerCase()
  const visiblePlayers = unlinkedPlayers.filter(player => player.id === playerId
    || playerLabels.get(player.id)?.toLowerCase().includes(normalizedPlayerSearch))
  const visibleAccounts = (accounts.data ?? []).filter(account =>
    account.email.toLowerCase().includes(normalizedLinkedSearch)
    || playerLabels.get(account.player_id)?.toLowerCase().includes(normalizedLinkedSearch))
  const save = useMutation({ mutationFn: (link: { playerId: string; email: string }) => linkPlayerAccount(link.playerId, link.email), onSuccess: async () => {
    setEmail(''); setPlayerId(''); setPlayerSearch(''); setInvalidEmail(false); closeLinkForm()
    await refreshAccounts()
  } })
  const unlink = useMutation({
    mutationFn: (account: { playerId: string; email: string; requestId: string }) => unlinkPlayerAccount(account.playerId, account.email, account.requestId),
    onSuccess: refreshAccounts,
  })
  async function confirmLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = playerLabels.get(playerId)
    if (!name || !unlinkedPlayers.some(player => player.id === playerId) || save.isPending || unlink.isPending) return
    const link = { playerId, email: email.trim() }
    if (!await confirm(t('bets.linkAccountConfirm', { name, email: link.email }), { title: t('bets.linkAccount'), confirmLabel: t('bets.linkAccount') })) return
    unlink.reset()
    save.mutate(link)
  }

  async function confirmUnlink(account: { playerId: string; email: string; name: string }) {
    if (save.isPending || unlink.isPending) return
    if (!await confirm(t('bets.unlinkConfirm', { email: account.email, name: account.name }), { title: t('bets.unlinkAccount'), confirmLabel: t('bets.unlinkAccount'), tone: 'danger' })) return
    save.reset()
    unlink.mutate({ ...account, requestId: crypto.randomUUID() })
  }
  if (!isAdmin) return null
  return <Card as="section" className="mb-6 text-[#F8FAFC]">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="ds-section-title text-[#F8FAFC]">{t('workspace.linkedAccounts')}</h2>
      <Button ref={linkTrigger} type="button" variant={showLinkForm ? 'secondary' : 'primary'} aria-expanded={showLinkForm} aria-controls={showLinkForm ? 'player-account-form' : undefined}
        onClick={() => { if (showLinkForm) closeLinkForm(); else setShowLinkForm(true) }}>{t(showLinkForm ? 'common.close' : 'bets.linkAccount')}</Button>
    </div>
    <p className="mt-2 text-sm text-[#B6C2D4]">{t('workspace.accountLinksHelp')}</p>
    {accounts.isLoading ? <p className="mt-3 text-sm text-[#B6C2D4]">{t('common.loading')}</p> : accounts.error ? <ErrorState message={betErrorMessage(accounts.error, t)} /> : <>
      {showLinkForm ? <form id="player-account-form" className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-[#2B3D58] bg-[#19283D]/60 p-4 lg:grid-cols-2 lg:items-end" onSubmit={confirmLink}>
        <label className="text-sm font-semibold text-[#F8FAFC] lg:col-span-2">
          {t('pool.searchLabel')}
          <TextInput ref={playerQueryInput} type="search" value={playerSearch} onChange={event => setPlayerSearch(event.target.value)} className="mt-1.5" />
        </label>
        <label className="min-w-0 text-sm font-semibold text-[#F8FAFC]">{t('bets.player')}<Select value={playerId} onValueChange={value => { setPlayerId(value); save.reset() }} disabled={!pool.isSuccess || save.isPending} className="mt-1.5 min-w-0 [&>span:first-child]:[overflow-wrap:anywhere] [&>span:first-child]:whitespace-normal">
          <option value="">{t('personal.chooseName')}</option>
          {visiblePlayers.map(player => <option key={player.id} value={player.id}>{playerLabels.get(player.id)}</option>)}
        </Select>
        {pool.isSuccess && visiblePlayers.length === 0 && <span className="mt-1 block font-normal text-[#B6C2D4]">{t('bets.noMatchingPlayers')}</span>}
        </label>
        <div className="min-w-0">
          <label htmlFor="player-account-email" className="block text-sm font-semibold text-[#F8FAFC]">{t('bets.email')}</label>
          <TextInput id="player-account-email" type="email" autoComplete="off" value={email}
            invalid={invalidEmail} aria-describedby={invalidEmail ? 'player-account-email-error' : undefined}
            onChange={event => { setEmail(event.target.value); setInvalidEmail(false); save.reset() }}
            onInvalid={event => { event.preventDefault(); setInvalidEmail(true); event.currentTarget.focus() }}
            disabled={save.isPending} required className="mt-1.5" />
          {invalidEmail && <p id="player-account-email-error" role="alert" className="mt-1 text-sm font-medium text-[#FCA5A5]">{t('bets.validAccountEmail')}</p>}
        </div>
        <Button type="submit" variant="primary" size="lg" disabled={!playerId || save.isPending || unlink.isPending}>{t('bets.linkAccount')}</Button>
      </form> : null}
      {!!accounts.data?.length && <label className="mt-4 block text-sm font-semibold text-[#F8FAFC]">
        {t('bets.searchLinkedAccounts')}
        <TextInput type="search" value={linkedSearch} onChange={event => setLinkedSearch(event.target.value)} className="mt-1.5 sm:max-w-md" />
      </label>}
      <ul className="mt-4 space-y-2 text-sm">{visibleAccounts.map(a => <li key={a.player_id} className="rounded-xl border border-[#2B3D58] bg-[#0B1422]"><details><summary className="flex min-h-14 cursor-pointer items-center gap-3 p-3.5"><div className="min-w-0 flex-1"><strong className="text-[#F8FAFC] [overflow-wrap:anywhere]">{playerLabels.get(a.player_id)}</strong><p className="break-all text-[#B6C2D4]">{a.email}</p></div><span aria-hidden="true" className="text-[#34D399]">⌄</span></summary><div className="border-t border-[#2B3D58] p-3.5"><Button type="button" variant="danger" disabled={save.isPending || unlink.isPending} onClick={() => void confirmUnlink({ playerId: a.player_id, email: a.email, name: playerLabels.get(a.player_id) ?? a.email })}>{t('bets.unlinkAccount')}</Button></div></details></li>)}</ul>
      {visibleAccounts.length === 0 && <p className="mt-4 text-sm text-[#B6C2D4]">{t(accounts.data?.length ? 'bets.noMatchingAccounts' : 'workspace.noLinkedAccounts')}</p>}
    </>}
    {save.error ? <ErrorState message={betErrorMessage(save.error, t)} /> : save.isSuccess ? <p role="status" className="mt-2 text-sm font-semibold text-[#34D399]">{t('bets.linked')}</p> : null}
    {unlink.error ? <ErrorState message={betErrorMessage(unlink.error, t)} /> : unlink.isSuccess ? <p role="status" className="mt-2 text-sm font-semibold text-[#34D399]">{t('bets.unlinkedAccount')}</p> : null}
    <details open={directoryOpen} onToggle={event => setDirectoryOpen(event.currentTarget.open)} className="mt-6 border-t border-[#2B3D58] pt-5">
      <summary className="min-h-11 cursor-pointer font-bold text-[#F8FAFC]">{t('bets.registeredAccounts')}</summary>
      <p className="mt-1 text-sm text-[#B6C2D4]">{t('bets.registeredAccountsHelp')}</p>
      <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); setSearch(searchInput.trim()); setOffset(0) }}>
        <label className="min-w-0 flex-1 text-sm font-semibold text-[#F8FAFC]">
          {t('bets.searchEmail')}
          <TextInput type="search" autoComplete="off" value={searchInput} onChange={event => setSearchInput(event.target.value)} className="mt-1.5" />
        </label>
        <Button type="submit" variant="secondary">{t('bets.searchAccounts')}</Button>
        <Button type="button" variant="secondary" disabled={directory.isFetching} onClick={() => void directory.refetch()}>{t('bets.refreshAccounts')}</Button>
      </form>
      {directory.isLoading ? <p role="status" className="mt-3 text-[#B6C2D4]">{t('common.loading')}</p> : directory.error ? <ErrorState message={betErrorMessage(directory.error, t)} /> : <>
        <ul className="mt-3 space-y-2 text-sm">{directory.data?.accounts.map(account => <li key={account.email} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2B3D58] bg-[#0B1422] p-3.5">
          <div className="min-w-0"><p className="break-all font-semibold text-[#F8FAFC]">{account.email}</p><p className="mt-1 [overflow-wrap:anywhere] text-xs text-[#B6C2D4]">{account.playerId ? t('bets.linkedToPlayer', { name: playerLabels.get(account.playerId) ?? account.playerName }) : t('bets.accountNotLinked')}</p></div>
          <div className="flex flex-wrap items-center gap-2">
            {!account.playerId ? <Button type="button" variant="secondary" onClick={() => { setEmail(account.email); setInvalidEmail(false); setShowLinkForm(true); if (showLinkForm) playerQueryInput.current?.focus() }}>{t('bets.useEmail')}</Button> : <Button type="button" variant="danger" disabled={save.isPending || unlink.isPending} onClick={() => void confirmUnlink({ playerId: account.playerId!, email: account.email, name: playerLabels.get(account.playerId!) ?? account.playerName ?? account.email })}>{t('bets.unlinkAccount')}</Button>}
            {account.passwordResetUserId ? <PlayerPasswordReset key={account.passwordResetUserId}
              email={account.email} userId={account.passwordResetUserId} /> : null}
          </div>
        </li>)}</ul>
        {!directory.data?.accounts.length ? <p className="mt-3 text-sm text-[#B6C2D4]">{t('bets.noRegisteredAccounts')}</p> : null}
        <nav aria-label={t('bets.accountPages')} className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-[#B6C2D4]">
          <Button type="button" variant="secondary" disabled={offset === 0} onClick={() => setOffset(value => Math.max(0, value - 25))}>{t('bets.previousAccounts')}</Button>
          <span>{t('bets.accountPage', { page: Math.floor(offset / 25) + 1, count: directory.data?.total ?? 0 })}</span>
          <Button type="button" variant="secondary" disabled={offset + 25 >= (directory.data?.total ?? 0)} onClick={() => setOffset(value => value + 25)}>{t('bets.nextAccounts')}</Button>
        </nav>
      </>}
    </details>
  </Card>
}
