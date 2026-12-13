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
  return <section className="mb-6 rounded-xl border border-slate-700/80 bg-[#0b111e] p-5 shadow-md text-slate-200">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-bold text-white">{t('workspace.linkedAccounts')}</h2>
      <button ref={linkTrigger} type="button" aria-expanded={showLinkForm} aria-controls={showLinkForm ? 'player-account-form' : undefined}
        onClick={() => { if (showLinkForm) closeLinkForm(); else setShowLinkForm(true) }} className="min-h-11 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500">{t(showLinkForm ? 'common.close' : 'bets.linkAccount')}</button>
    </div>
    <p className="mt-2 text-sm text-slate-400">{t('workspace.accountLinksHelp')}</p>
    {accounts.isLoading ? <p className="text-slate-400">{t('common.loading')}</p> : accounts.error ? <ErrorState message={betErrorMessage(accounts.error, t)} /> : <>
      {showLinkForm ? <form id="player-account-form" className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-slate-800 bg-[#070a12]/80 p-4 lg:grid-cols-2 lg:items-end" onSubmit={confirmLink}>
        <label className="text-sm font-semibold text-slate-200 lg:col-span-2">
          {t('pool.searchLabel')}
          <input ref={playerQueryInput} type="search" value={playerSearch} onChange={event => setPlayerSearch(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-700 bg-[#0b111e] px-3 text-white" />
        </label>
        <label className="min-w-0 text-sm font-semibold text-slate-200">{t('bets.player')}<Select value={playerId} onValueChange={value => { setPlayerId(value); save.reset() }} disabled={!pool.isSuccess || save.isPending} className="mt-1 min-w-0 [&>span:first-child]:[overflow-wrap:anywhere] [&>span:first-child]:whitespace-normal">
          <option value="">{t('personal.chooseName')}</option>
          {visiblePlayers.map(player => <option key={player.id} value={player.id}>{playerLabels.get(player.id)}</option>)}
        </Select>
        {pool.isSuccess && visiblePlayers.length === 0 && <span className="mt-1 block font-normal text-slate-400">{t('bets.noMatchingPlayers')}</span>}
        </label>
        <div className="min-w-0">
          <label htmlFor="player-account-email" className="block text-sm font-semibold text-slate-200">{t('bets.email')}</label>
          <input id="player-account-email" type="email" autoComplete="off" value={email}
            aria-invalid={invalidEmail ? true : undefined} aria-describedby={invalidEmail ? 'player-account-email-error' : undefined}
            onChange={event => { setEmail(event.target.value); setInvalidEmail(false); save.reset() }}
            onInvalid={event => { event.preventDefault(); setInvalidEmail(true); event.currentTarget.focus() }}
            disabled={save.isPending} required className="mt-1 min-h-11 w-full rounded-lg border border-slate-700 bg-[#0b111e] px-3 text-white aria-invalid:border-rose-500" />
          {invalidEmail && <p id="player-account-email-error" role="alert" className="mt-1 text-sm text-rose-400">{t('bets.validAccountEmail')}</p>}
        </div>
        <button disabled={!playerId || save.isPending || unlink.isPending} className="min-h-11 rounded-lg bg-emerald-600 px-4 font-bold text-white hover:bg-emerald-500 disabled:opacity-50">{t('bets.linkAccount')}</button>
      </form> : null}
      {!!accounts.data?.length && <label className="mt-4 block text-sm font-semibold text-slate-200">
        {t('bets.searchLinkedAccounts')}
        <input type="search" value={linkedSearch} onChange={event => setLinkedSearch(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-700 bg-[#070a12] px-3 text-white sm:max-w-md" />
      </label>}
      <ul className="mt-4 space-y-2 text-sm">{visibleAccounts.map(a => <li key={a.player_id} className="rounded-lg border border-slate-800 bg-[#070a12]/70"><details><summary className="flex min-h-14 cursor-pointer items-center gap-3 p-3"><div className="min-w-0 flex-1"><strong className="text-slate-100 [overflow-wrap:anywhere]">{playerLabels.get(a.player_id)}</strong><p className="break-all text-slate-400">{a.email}</p></div><span aria-hidden="true" className="text-emerald-300">⌄</span></summary><div className="border-t border-slate-800 p-3"><button type="button" disabled={save.isPending || unlink.isPending} onClick={() => void confirmUnlink({ playerId: a.player_id, email: a.email, name: playerLabels.get(a.player_id) ?? a.email })} className="min-h-11 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 font-bold text-rose-200 hover:bg-rose-900/50 disabled:opacity-50">{t('bets.unlinkAccount')}</button></div></details></li>)}</ul>
      {visibleAccounts.length === 0 && <p className="mt-4 text-sm text-slate-400">{t(accounts.data?.length ? 'bets.noMatchingAccounts' : 'workspace.noLinkedAccounts')}</p>}
    </>}
    {save.error ? <ErrorState message={betErrorMessage(save.error, t)} /> : save.isSuccess ? <p role="status" className="mt-2 text-sm text-emerald-300">{t('bets.linked')}</p> : null}
    {unlink.error ? <ErrorState message={betErrorMessage(unlink.error, t)} /> : unlink.isSuccess ? <p role="status" className="mt-2 text-sm text-emerald-300">{t('bets.unlinkedAccount')}</p> : null}
    <details open={directoryOpen} onToggle={event => setDirectoryOpen(event.currentTarget.open)} className="mt-6 border-t border-slate-800 pt-5">
      <summary className="min-h-11 cursor-pointer font-bold text-white">{t('bets.registeredAccounts')}</summary>
      <p className="mt-1 text-sm text-slate-400">{t('bets.registeredAccountsHelp')}</p>
      <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); setSearch(searchInput.trim()); setOffset(0) }}>
        <label className="min-w-0 flex-1 text-sm font-semibold text-slate-200">
          {t('bets.searchEmail')}
          <input type="search" autoComplete="off" value={searchInput} onChange={event => setSearchInput(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-700 bg-[#070a12] px-3 text-white" />
        </label>
        <button type="submit" className="min-h-11 rounded-lg border border-slate-700 bg-slate-900 px-4 text-sm font-bold text-emerald-300 hover:bg-slate-800">{t('bets.searchAccounts')}</button>
        <button type="button" disabled={directory.isFetching} onClick={() => void directory.refetch()} className="min-h-11 rounded-lg border border-slate-700 bg-slate-900 px-4 text-sm font-bold text-emerald-300 hover:bg-slate-800 disabled:opacity-50">{t('bets.refreshAccounts')}</button>
      </form>
      {directory.isLoading ? <p role="status" className="mt-3 text-slate-400">{t('common.loading')}</p> : directory.error ? <ErrorState message={betErrorMessage(directory.error, t)} /> : <>
        <ul className="mt-3 space-y-2 text-sm">{directory.data?.accounts.map(account => <li key={account.email} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#070a12]/70 p-3">
          <div className="min-w-0"><p className="break-all font-semibold text-white">{account.email}</p><p className="mt-1 [overflow-wrap:anywhere] text-xs text-slate-400">{account.playerId ? t('bets.linkedToPlayer', { name: playerLabels.get(account.playerId) ?? account.playerName }) : t('bets.accountNotLinked')}</p></div>
          <div className="flex flex-wrap items-center gap-2">
            {!account.playerId ? <button type="button" onClick={() => { setEmail(account.email); setInvalidEmail(false); setShowLinkForm(true); if (showLinkForm) playerQueryInput.current?.focus() }} className="min-h-11 rounded-lg border border-emerald-400/35 bg-emerald-950/50 px-3 font-bold text-emerald-200 hover:bg-emerald-900/50">{t('bets.useEmail')}</button> : <button type="button" disabled={save.isPending || unlink.isPending} onClick={() => void confirmUnlink({ playerId: account.playerId!, email: account.email, name: playerLabels.get(account.playerId!) ?? account.playerName ?? account.email })} className="min-h-11 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 font-bold text-rose-200 hover:bg-rose-900/50 disabled:opacity-50">{t('bets.unlinkAccount')}</button>}
            {account.passwordResetUserId ? <PlayerPasswordReset key={account.passwordResetUserId}
              email={account.email} userId={account.passwordResetUserId} /> : null}
          </div>
        </li>)}</ul>
        {!directory.data?.accounts.length ? <p className="mt-3 text-sm text-slate-400">{t('bets.noRegisteredAccounts')}</p> : null}
        <nav aria-label={t('bets.accountPages')} className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-300">
          <button type="button" disabled={offset === 0} onClick={() => setOffset(value => Math.max(0, value - 25))} className="min-h-11 rounded-lg border border-slate-700 bg-slate-900 px-3 font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-40">{t('bets.previousAccounts')}</button>
          <span>{t('bets.accountPage', { page: Math.floor(offset / 25) + 1, count: directory.data?.total ?? 0 })}</span>
          <button type="button" disabled={offset + 25 >= (directory.data?.total ?? 0)} onClick={() => setOffset(value => value + 25)} className="min-h-11 rounded-lg border border-slate-700 bg-slate-900 px-3 font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-40">{t('bets.nextAccounts')}</button>
        </nav>
      </>}
    </details>
  </section>
}
