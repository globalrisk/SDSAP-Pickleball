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
    <button ref={trigger} type="button" aria-expanded={open} aria-controls="profile-menu" onClick={() => setOpen(value => !value)} className="ds-interactive inline-flex min-h-11 max-w-48 items-center gap-2 rounded-xl border border-ds-border bg-ds-secondary px-3 text-sm font-bold text-ds-text shadow-[0_2px_8px_-2px_rgba(2,6,23,0.55)] hover:border-ds-muted hover:bg-ds-secondary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-accent">
      <PlayerAvatar name={name} avatarUrl={account.data?.avatarUrl} size="sm" tone="dark" />
      <span className="truncate">{t('me.title')}</span><span aria-hidden="true" className="text-ds-muted">▾</span>
    </button>
    {open ? <nav id="profile-menu" aria-label={t('me.menu')} className="themed-popover absolute right-0 top-full z-40 mt-2 w-64 rounded-2xl border border-ds-border/80 bg-ds-elevated p-2 text-ds-text shadow-[0_20px_44px_-12px_rgba(2,6,23,0.9)]">
      <div className="mb-1 flex items-center gap-2.5 border-b border-ds-border-subtle px-3 py-2.5">
        <PlayerAvatar name={name} avatarUrl={account.data?.avatarUrl} size="sm" tone="dark" />
        <p className="min-w-0 truncate text-sm font-bold text-ds-text">{name}</p>
      </div>
      {PROFILE_TABS.map(tab => <Link key={tab} to={leaguePath(`/me?tab=${tab}`)} className="ds-interactive flex min-h-11 items-center rounded-xl px-3 py-2 text-sm font-semibold text-ds-text hover:bg-ds-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-accent">{t(`me.menuItems.${tab}`)}</Link>)}
      <button type="button" disabled={pending} onClick={() => void logout()} className="ds-interactive mt-1 flex min-h-11 w-full items-center rounded-xl border-t border-ds-border-subtle px-3 py-2 text-sm font-bold text-[#F87171] hover:bg-[#F87171]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F87171] disabled:opacity-50">{t('auth.signOut')}</button>
      {failed ? <p role="alert" className="p-3 text-sm text-[#F87171]">{t('me.signOutError')}</p> : null}
    </nav> : null}
  </div>
}
