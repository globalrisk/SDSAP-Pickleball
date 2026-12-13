import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { useLeague } from '../context/LeagueContext'
import { useMyPlayerAccount } from '../hooks/useBets'
import { PROFILE_TABS } from '../lib/myProfile'
import { PlayerAvatar } from './PlayerAvatar'

export function ProfileMenu() {
  const { t } = useTranslation()
  const { user, signOut } = useAuth()
  const { leaguePath } = useLeague()
  const account = useMyPlayerAccount()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => { setOpen(false) }, [location.key])
  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])
  async function logout() {
    setPending(true)
    setFailed(false)
    try { await signOut() } catch { setFailed(true) } finally { setPending(false) }
  }
  if (!user) return null
  const name = account.data?.name ?? t('me.title')
  return <div ref={root} className="relative hidden sm:block" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }} onKeyDown={event => {
    if (event.key === 'Escape') { setOpen(false); trigger.current?.focus() }
  }}>
    <button ref={trigger} type="button" aria-expanded={open} aria-controls="profile-menu" onClick={() => setOpen(value => !value)} className="inline-flex min-h-11 max-w-48 items-center gap-2 rounded-lg border border-slate-700/90 bg-slate-900/90 px-3 text-sm font-bold text-slate-100 hover:border-slate-500 hover:bg-slate-800/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400">
      <PlayerAvatar name={name} avatarUrl={account.data?.avatarUrl} size="sm" tone="dark" />
      <span className="truncate">{t('me.title')}</span><span aria-hidden="true" className="text-slate-400">⌄</span>
    </button>
    {open ? <nav id="profile-menu" aria-label={t('me.menu')} className="absolute right-0 top-full z-40 mt-2 w-64 rounded-xl border border-slate-700/90 bg-[#0d1424] p-2 text-slate-100 shadow-2xl shadow-black/70">
      <div className="flex items-center gap-2.5 border-b border-slate-800 px-3 py-2">
        <PlayerAvatar name={name} avatarUrl={account.data?.avatarUrl} size="sm" tone="dark" />
        <p className="min-w-0 truncate text-sm font-bold text-white">{name}</p>
      </div>
      {PROFILE_TABS.map(tab => <Link key={tab} to={leaguePath(`/me?tab=${tab}`)} className="flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-800/80 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400">{t(`me.menuItems.${tab}`)}</Link>)}
      <button type="button" disabled={pending} onClick={() => void logout()} className="mt-1 flex min-h-11 w-full items-center rounded-lg border-t border-slate-800 px-3 py-2 text-sm font-semibold text-rose-400 hover:bg-rose-950/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:opacity-50">{t('auth.signOut')}</button>
      {failed ? <p role="alert" className="p-3 text-sm text-rose-400">{t('me.signOutError')}</p> : null}
    </nav> : null}
  </div>
}
