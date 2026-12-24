import { useLeagueScroll } from './hooks/useLeagueScroll'
import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
import { Link, NavLink, Outlet, useLocation, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { GlobalLoadingOverlay } from './components/GlobalLoadingOverlay'
import { LanguageSwitcher } from './components/LanguageSwitcher'
import { LeagueSelector } from './components/LeagueSelector'
import { SeasonSelector } from './components/SeasonSelector'
import { ProfileMenu } from './components/ProfileMenu'
import { useAuth } from './context/AuthContext'
import { useLeague } from './context/LeagueContext'
import { useSeason } from './context/SeasonContext'
import { resolveSetupSection, visibleSetupSections } from './lib/setupWorkspace'
import { visiblePrimaryNavItems } from './lib/navigation'
import { SetupSectionIcon } from './components/SetupWorkspace'

const globalManageItems = [
  { to: '/players', labelKey: 'nav.players' },
  { to: '/admin/leagues/new', labelKey: 'league.create' },
  { to: '/account', labelKey: 'nav.account' },
] as const

function navClassName(isActive: boolean, mobile = false) {
  const base = mobile
    ? 'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-2 text-center text-[11px] leading-tight font-medium sm:text-xs transition-colors min-h-12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-1 focus-visible:ring-offset-[#090e1b]'
    : 'whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition-colors min-h-10 inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-1 focus-visible:ring-offset-[#090e1b]'

  return isActive
    ? `${base} ${mobile ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/30' : 'bg-emerald-500/18 text-emerald-300 ring-1 ring-emerald-400/35'}`
    : `${base} ${mobile ? 'text-slate-400 active:bg-slate-800/70' : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'}`
}

export function AppLayout() {
  const { t } = useTranslation()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const { league, leaguePath } = useLeague()
  const { user, isAdmin, signOut } = useAuth()
  const { selectedSeason } = useSeason()
  useLeagueScroll(league.id, selectedSeason?.id)
  const [switching, setSwitching] = useState(false)
  useEffect(() => setSwitching(false), [league.id, selectedSeason?.id])
  const [moreOpen, setMoreOpen] = useState(false)
  const [manageOpen, setManageOpen] = useState(false)
  const [mobileManageOpen, setMobileManageOpen] = useState(false)
  const moreTrigger = useRef<HTMLButtonElement>(null)
  const manageTrigger = useRef<HTMLButtonElement>(null)
  const morePanel = useRef<HTMLDivElement>(null)
  const managePanel = useRef<HTMLDivElement>(null)
  const header = useRef<HTMLElement>(null)
  const bottomNav = useRef<HTMLElement>(null)
  const main = useRef<HTMLElement>(null)
  const currentPath = useRef(location.pathname)
  const navItems = visiblePrimaryNavItems(selectedSeason?.format === 'team_duel')
  const mobilePrimaryItems = navItems.slice(0, 4)
  const mobileMoreItems = [{ to: '/bets', labelKey: 'bets.title' } ] as const
  const itemPath = (item: {to:string}) => leaguePath(item.to === '/' ? '' : item.to)
  const globalManagement = globalManageItems.some(item => location.pathname === leaguePath(item.to))
  const manageActive = globalManagement || location.pathname === leaguePath('/setup')
  const showLogoWarning = isAdmin && params.get('logoWarning') === '1' && !league.logo_url
  const showRosterShortcut = league.status === 'active' && !!selectedSeason
  const moreActive = ['/login','/me'].some(path => location.pathname === leaguePath(path)) || mobileMoreItems.some((item) => location.pathname.startsWith(itemPath(item))) || (isAdmin && manageActive)

  useLayoutEffect(() => {
    const root = document.documentElement
    function updateInsets() {
      root.style.setProperty('--league-header-height', `${header.current?.getBoundingClientRect().height ?? 0}px`)
      root.style.setProperty('--league-nav-height', `${bottomNav.current?.getBoundingClientRect().height ?? 0}px`)
    }
    updateInsets()
    const observer = new ResizeObserver(updateInsets)
    if (header.current) observer.observe(header.current)
    if (bottomNav.current) observer.observe(bottomNav.current)
    return () => {
      observer.disconnect()
      root.style.removeProperty('--league-header-height')
      root.style.removeProperty('--league-nav-height')
    }
  }, [])

  useEffect(() => {
    if (currentPath.current === location.pathname) return
    currentPath.current = location.pathname
    setMoreOpen(false)
    setManageOpen(false)
    setMobileManageOpen(false)
    if (!location.hash) {
      const heading = main.current?.querySelector('h1') ?? main.current
      heading?.focus({ preventScroll: true })
    }
  }, [location.hash, location.pathname])

  useEffect(() => {
    if (manageOpen) managePanel.current?.querySelector('a')?.focus()
  }, [manageOpen])

  useEffect(() => {
    if (moreOpen) morePanel.current?.querySelector<HTMLElement>('button, a')?.focus()
  }, [moreOpen])

  function closeManage() {
    manageTrigger.current?.focus()
    setManageOpen(false)
  }

  function closeMore() {
    moreTrigger.current?.focus()
    setMoreOpen(false)
  }

  function closeOnEscape(event: KeyboardEvent, close: () => void) {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    event.preventDefault()
    close()
  }

  function leavesPanel(event: FocusEvent, trigger: HTMLButtonElement | null) {
    const next = event.relatedTarget
    return next instanceof Node && next !== trigger && !event.currentTarget.contains(next)
  }

  useEffect(() => {
    document.title = `${league.name} · Pickleball`
  }, [league.name])

  return (
    <div
      className="league-app min-h-dvh bg-[#070a12] text-slate-100"
      style={{
        backgroundImage:
          'radial-gradient(ellipse at 14% 0%, rgba(16, 185, 129, 0.10), transparent 46%), radial-gradient(ellipse at 86% 6%, rgba(124, 58, 237, 0.08), transparent 45%)',
      }}
    >
      <a href="#league-main" onClick={event => {
        event.preventDefault()
        main.current?.focus()
      }} className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[85] focus:rounded-lg focus:bg-slate-900 focus:px-4 focus:py-3 focus:font-semibold focus:text-emerald-300 focus:ring-2 focus:ring-emerald-400">{t('nav.skipToContent')}</a>
      <GlobalLoadingOverlay />
      <header
        ref={header}
        className="sticky top-0 z-20 border-b border-slate-800/90 bg-[#090e1b]/92 backdrop-blur supports-[backdrop-filter]:bg-[#090e1b]/82"
      >
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-2 lg:flex lg:min-h-14">
            <div className="order-1 flex min-w-0 items-center gap-2">
              {league.logo_url ? (
                <img src={league.logo_url} alt="" className="h-9 w-9 shrink-0 rounded-xl object-cover ring-1 ring-white/15" />
              ) : (
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-700 text-sm font-black text-white shadow-[0_0_16px_rgba(16,185,129,0.3)]" aria-hidden="true">
                  {league.name.slice(0, 2).toUpperCase()}
                </span>
              )}
              <Dialog.Root open={switching} onOpenChange={setSwitching}>
                <Dialog.Trigger className="flex min-h-11 min-w-0 items-center gap-1 text-sm font-bold lg:hidden">
                  <span className="truncate">{league.name}</span> · <span className="truncate text-emerald-200">{selectedSeason?.name ?? t('season.label')}</span> ▾
                </Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
                  <Dialog.Content aria-describedby={undefined} className="fixed inset-x-0 bottom-0 z-50 grid gap-4 rounded-t-2xl bg-slate-950 p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-white">
                    <Dialog.Title className="wrap-anywhere pr-12 font-bold">{league.name}</Dialog.Title>
                    <Dialog.Close aria-label={t('common.close')} className="absolute right-2 top-2 size-11">×</Dialog.Close>
                    <LeagueSelector />
                    {!globalManagement && <SeasonSelector />}
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>
              <span className="hidden lg:block truncate text-base font-extrabold tracking-tight text-white sm:text-lg">{league.name}</span>
            </div>
            <div className="order-3 col-span-2 hidden lg:flex min-w-0 gap-2 lg:order-2 lg:ml-auto">
              <LeagueSelector />
              {globalManagement
                ? <span className="inline-flex min-h-9 items-center rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 text-sm font-semibold text-emerald-300">{t('workspace.globalGroup')}</span>
                : <SeasonSelector />}
            </div>
            <div className="order-2 flex shrink-0 items-center gap-1.5 lg:order-3 lg:gap-2">
              <div className="hidden lg:block"><LanguageSwitcher /></div>
              {user ? (
                <ProfileMenu />
              ) : (
                <NavLink to={leaguePath('/login')} className="inline-flex min-h-11 min-w-11 justify-center items-center rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 text-xs font-bold text-slate-200 hover:border-emerald-500/50 hover:text-white sm:inline-flex">
                  <span className="sr-only sm:not-sr-only">{t('auth.signIn')}</span>
                  <svg aria-hidden className="sm:hidden" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="7" r="4"/><path d="M4 22v-2a8 7 0 0 1 16 0v2"/></svg>
                </NavLink>
              )}
            </div>
          </div>
          <nav aria-label={t('nav.primary')} className="hidden gap-1 overflow-x-auto p-1 pb-3 lg:flex">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={itemPath(item)}
                end={'end' in item ? item.end : undefined}
                className={({ isActive }) => navClassName(isActive || (item.to === '/standings' && location.pathname === leaguePath('/rankings')))}
              >
                {t(item.desktopKey)}
              </NavLink>
            ))}
            <button onClickCapture={e => { moreTrigger.current = e.currentTarget }} className={navClassName(moreOpen || moreActive)} aria-expanded={moreOpen} onClick={() => setMoreOpen(!moreOpen)}>{t('nav.more')}</button>
            {isAdmin ? (
              <button
                ref={manageTrigger}
                type="button"
                className={navClassName(manageActive || manageOpen)}
                aria-expanded={manageOpen}
                aria-controls={manageOpen ? 'desktop-manage-menu' : undefined}
                onKeyDown={event => { if (manageOpen) closeOnEscape(event, closeManage) }}
                onClick={() => setManageOpen((open) => !open)}
              >
                {t('nav.manage')}
                <span aria-hidden="true" className="ml-1 text-xs">▾</span>
              </button>
            ) : null}
          </nav>
        </div>
        {isAdmin && manageOpen ? (
          <>
            <div aria-hidden="true" className="fixed inset-0 z-20 hidden lg:block" onClick={closeManage} />
            <div id="desktop-manage-menu" ref={managePanel}
              onKeyDown={event => closeOnEscape(event, closeManage)}
              onBlur={event => { if (leavesPanel(event, manageTrigger.current)) setManageOpen(false) }}
              className="absolute right-4 top-full z-30 hidden max-h-[calc(100dvh-var(--league-header-height,8rem)-1rem)] w-[min(46rem,calc(100vw-2rem))] overflow-y-auto rounded-b-2xl border border-slate-700/90 bg-[#0d1424] p-2 text-slate-100 shadow-2xl shadow-black/60 lg:block">
              <ManageLinks onNavigate={closeManage} />
            </div>
          </>
        ) : null}
      </header>

      <main id="league-main" ref={main} tabIndex={-1} className="mx-auto max-w-5xl px-4 pt-4 pb-[calc(var(--league-nav-height,4rem)+1rem)] sm:px-6 sm:pt-6">
        {showLogoWarning && (
          <div role="status" className="mb-4 flex flex-wrap items-center gap-x-4 rounded-xl border border-amber-400/35 bg-amber-950/45 px-4 py-2 text-sm text-amber-100">
            <p className="flex-1">{t('leagueCreate.logoUploadFailed')}</p>
            <Link to={leaguePath('/setup?section=settings&logoWarning=1#league-logo')} className="inline-flex min-h-11 items-center font-semibold text-amber-300 underline">{t('leagueCreate.retryLogo')}</Link>
            <button type="button" onClick={() => setParams(previous => {
              const next = new URLSearchParams(previous)
              next.delete('logoWarning')
              return next
            }, { replace: true })} className="min-h-11 font-semibold text-amber-200">{t('common.close')}</button>
          </div>
        )}
        <Outlet />
      </main>

      <nav ref={bottomNav} aria-label={t('nav.primary')} className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-800/90 bg-[#090e1b]/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-lg items-stretch justify-between gap-1">
          {mobilePrimaryItems.map((item) => (
            <NavLink
              key={item.to}
              to={itemPath(item)}
              end={'end' in item ? item.end : undefined}
              className={({ isActive }) => navClassName(isActive || (item.to === '/standings' && location.pathname === leaguePath('/rankings')), true)}
            >
              <NavIcon to={item.to} />
              <span className="max-w-full [overflow-wrap:anywhere]">{t(item.labelKey)}</span>
            </NavLink>
          ))}
          <button
            onClickCapture={e => { moreTrigger.current = e.currentTarget }}
            type="button"
            className={navClassName(moreActive || moreOpen, true)}
            aria-expanded={moreOpen}
            aria-controls={moreOpen ? 'mobile-more-menu' : undefined}
            onKeyDown={event => { if (moreOpen) closeOnEscape(event, closeMore) }}
            onClick={() => {
              if (!moreOpen) setMobileManageOpen(isAdmin && manageActive)
              setMoreOpen(!moreOpen)
            }}
          >
            <MoreIcon />
            <span>{t('nav.more')}</span>
          </button>
        </div>
      </nav>

      {moreOpen ? (
        <>
          <div aria-hidden="true" className="fixed inset-0 z-20 bg-black/55 backdrop-blur-[2px]" onClick={closeMore} />
          <div
            id="mobile-more-menu"
            ref={morePanel}
            onKeyDown={event => closeOnEscape(event, closeMore)}
            onBlur={event => { if (leavesPanel(event, moreTrigger.current)) setMoreOpen(false) }}
            className="fixed inset-x-3 bottom-[calc(var(--league-nav-height,4rem)+0.5rem)] z-30 mx-auto max-h-[calc(100dvh-var(--league-nav-height,4rem)-1rem)] max-w-sm overflow-y-auto overscroll-contain rounded-2xl border border-slate-700/90 bg-[#0d1424] p-2 text-slate-100 shadow-2xl shadow-black/70 lg:bottom-auto lg:top-[var(--league-header-height)]"
          >
            {user ? <div className="mb-1 border-b border-slate-800 pb-1"><NavLink to={leaguePath('/me?tab=overview')} onClick={closeMore} className="flex min-h-12 items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-slate-100 hover:bg-slate-800/70 focus-visible:ring-2 focus-visible:ring-emerald-400"><NavIcon to="/account" />{t('me.title')}</NavLink></div> :
              <NavLink to={leaguePath('/login')} onClick={closeMore} className="flex min-h-12 items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-slate-200 hover:bg-slate-800/70"><span aria-hidden="true">↳</span>{t('auth.signIn')}</NavLink>}
            {isAdmin && showRosterShortcut && (
                    <Link to={leaguePath('/setup?section=roster')} onClick={closeMore} className="flex min-h-11 items-center gap-2 px-4 text-sm font-semibold text-emerald-300 underline">
                      <SetupSectionIcon section="roster" />{t('workspace.sections.roster')}
                    </Link>
                  )}
            {mobileMoreItems.map((item) => (
              <NavLink
                key={item.to}
                to={itemPath(item)}
                onClick={closeMore}
                className={({ isActive }) =>
                  `flex min-h-12 items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                    isActive
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-200 hover:bg-slate-800/70'
                  }`
                }
              >
                <NavIcon to={item.to} />
                {t(item.labelKey)}
              </NavLink>
            ))}
            <div className="flex items-center justify-between px-4 py-2 text-sm">{t('language.label')}<LanguageSwitcher /></div>
            {isAdmin && (
              <div className="mb-1 border-b border-slate-800 pb-1">
                  <button
                    type="button"
                    className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-semibold ${manageActive || mobileManageOpen ? 'bg-emerald-500/15 text-emerald-300' : 'text-slate-200 hover:bg-slate-800/70'}`}
                    aria-expanded={mobileManageOpen}
                    aria-controls="mobile-manage-menu"
                    onClick={() => setMobileManageOpen((open) => !open)}
                  >
                    <NavIcon to="/setup" />
                    <span className="flex-1">{t('nav.manage')}</span>
                    <span aria-hidden="true">{mobileManageOpen ? '▴' : '▾'}</span>
                  </button>
                  {mobileManageOpen ? (
                    <div id="mobile-manage-menu" className="border-l-2 border-slate-700 pl-2">
                      <ManageLinks onNavigate={closeMore} />
                    </div>
                  ) : null}
                </div>
            )}
            {user && <button type="button" onClick={() => void signOut()} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-semibold text-rose-400 hover:bg-rose-950/40"><span aria-hidden="true">↪</span>{t('auth.signOut')}</button>}
          </div>
        </>
      ) : null}
    </div>
  )
}

function ManageLinks({ onNavigate }: { onNavigate: () => void }) {
  const { t } = useTranslation()
  const { league, leaguePath } = useLeague()
  const { selectedSeason } = useSeason()
  const { pathname, search } = useLocation()
  const selectedSection = pathname === leaguePath('/setup')
    ? resolveSetupSection(new URLSearchParams(search).get('section'))
    : null
  const sections = visibleSetupSections(selectedSeason?.format === 'team_duel', league.status === 'archived')
  const groups = [
    {
      label: selectedSeason?.name ?? t('workspace.seasonGroup'),
      items: sections.season.map(section => ({
        to: `/setup?section=${section}`, label: t(`workspace.sections.${section}`), active: selectedSection === section,
        icon: <SetupSectionIcon section={section} />,
      })),
    },
    {
      label: league.name,
      items: sections.league.map(section => ({
        to: `/setup?section=${section}`, label: t(`workspace.sections.${section}`), active: selectedSection === section,
        icon: <SetupSectionIcon section={section} />,
      })),
    },
    {
      label: t('workspace.globalGroup'),
      items: globalManageItems.map(item => ({
        to: item.to, label: t(item.labelKey), active: pathname === leaguePath(item.to),
        icon: <NavIcon to={item.to} />,
      })),
    },
  ].filter(group => group.items.length > 0)

  return (
    <nav aria-label={t('nav.manage')} className="grid gap-4 p-2 lg:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
      {groups.map((group, index) => (
        <div key={index}>
          <p className="mb-1 break-words px-3 text-xs font-semibold uppercase tracking-wider text-emerald-400">{group.label}</p>
          <ul className="space-y-1">
            {group.items.map(item => (
              <li key={item.to}>
                <Link to={leaguePath(item.to)} onClick={onNavigate} aria-current={item.active ? 'page' : undefined}
                  className={`flex min-h-11 items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${item.active ? 'bg-emerald-600 text-white' : 'text-slate-200 hover:bg-slate-800/80 hover:text-white'}`}>
                  <span aria-hidden="true" className="shrink-0">{item.icon}</span>
                  <span className="min-w-0 break-words">{item.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

function MoreIcon() {
  return (
    <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="5" cy="12" r="1.75" />
      <circle cx="12" cy="12" r="1.75" />
      <circle cx="19" cy="12" r="1.75" />
    </svg>
  )
}

function NavIcon({ to }: { to: string }) {
  const className = 'h-5 w-5'
  switch (to) {
    case '/':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
        </svg>
      )
    case '/standings':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
      )
    case '/live':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.111 16.404a5.5 5.5 0 017.778 0M5.05 13.343a9.828 9.828 0 0113.9 0M1.989 10.282a14.157 14.157 0 0120.022 0M12 20h.01" />
        </svg>
      )
    case '/matches':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      )
    case '/rankings':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
        </svg>
      )
    case '/bets':
      return <span aria-hidden="true" className={`${className} inline-flex items-center justify-center`}>🥒</span>
    case '/account':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <circle cx="12" cy="8" r="4" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 21a8 8 0 0116 0" />
        </svg>
      )
    case '/setup':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      )
    case '/players':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M16 20H4a2 2 0 01-2-2v-1a5 5 0 015-5h4a5 5 0 015 5v1a2 2 0 01-2 2zM9 9a3 3 0 100-6 3 3 0 000 6zM20 8v6m-3-3h6" />
        </svg>
      )
    case '/admin/leagues/new':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m-7-7h14" />
        </svg>
      )
    default:
      return null
  }
}
