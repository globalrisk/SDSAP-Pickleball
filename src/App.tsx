import { useLeagueScroll } from './hooks/useLeagueScroll'
import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type MouseEvent, type KeyboardEvent } from 'react'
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
import {
  HolidayBottomNavTrim,
  HolidayHeaderTrim,
  HolidayLogoAccessory,
  HolidayNavIcon,
  LeagueHolidayThemeProvider,
  QuickThemeSwitcher,
  type HolidayNavIconSlot,
} from './features/holiday-theme'

const globalManageItems = [
  { to: '/players', labelKey: 'nav.players' },
  { to: '/admin/themes', labelKey: 'nav.holidayThemes' },
  { to: '/admin/leagues/new', labelKey: 'league.create' },
  { to: '/account', labelKey: 'nav.account' },
] as const

function navClassName(isActive: boolean, mobile = false) {
  const base = mobile
    ? 'ds-interactive flex min-w-0 flex-1 flex-col items-center justify-center gap-1 border-transparent px-1 pt-2.5 pb-2 text-center font-[var(--font-display)] text-[11px] tracking-wide leading-tight sm:text-xs min-h-14 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-accent focus-visible:ring-offset-1 focus-visible:ring-offset-ds-bg'
    : 'ds-interactive whitespace-nowrap rounded-md border px-3.5 py-2 font-[var(--font-display)] text-sm tracking-wide uppercase min-h-11 inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-accent focus-visible:ring-offset-1 focus-visible:ring-offset-ds-bg'

  return isActive
    ? `${base} ${
        mobile
          ? 'ds-hex-dock-active font-bold text-ds-gold-bright'
          : 'border-ds-gold/75 bg-gradient-to-b from-[#1e314e] to-[#111e33] font-bold text-ds-gold-bright shadow-[inset_0_-2px_0_var(--color-ds-gold),0_6px_18px_-10px_rgba(200,170,110,0.55)]'
      }`
    : `${base} ${
        mobile
          ? 'font-semibold text-ds-muted hover:bg-ds-elevated/50 hover:text-ds-text active:bg-ds-secondary'
          : 'border-transparent font-semibold text-ds-muted hover:border-ds-gold/35 hover:bg-ds-elevated/80 hover:text-ds-text'
      }`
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
  const mobileMoreItems = [{ to: '/bets', labelKey: 'bets.title' }] as const
  const itemPath = (item: { to: string }) => leaguePath(item.to === '/' ? '' : item.to)
  function returnHome(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    window.scrollTo(0, 0)
  }
  const globalManagement = globalManageItems.some(item => location.pathname === leaguePath(item.to))
  const manageActive = globalManagement || location.pathname === leaguePath('/setup')
  const showLogoWarning = isAdmin && params.get('logoWarning') === '1' && !league.logo_url
  const showRosterShortcut = league.status === 'active' && !!selectedSeason
  const moreActive = ['/login', '/me'].some(path => location.pathname === leaguePath(path)) || mobileMoreItems.some((item) => location.pathname.startsWith(itemPath(item))) || (isAdmin && manageActive)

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
    <LeagueHolidayThemeProvider>
    <div
      className="league-app min-h-dvh bg-ds-bg text-ds-text"
      style={{
        backgroundImage:
          'radial-gradient(ellipse at 14% 0%, var(--ds-glow-1), transparent 46%), radial-gradient(ellipse at 86% 4%, var(--ds-glow-2), transparent 44%)',
      }}
    >
      <a href="#league-main" onClick={event => {
        event.preventDefault()
        main.current?.focus()
      }} className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[85] focus:rounded-xl focus:border focus:border-ds-accent focus:bg-ds-elevated focus:px-4 focus:py-3 focus:font-bold focus:text-ds-accent focus:shadow-xl">{t('nav.skipToContent')}</a>
      <GlobalLoadingOverlay />
      <header
        ref={header}
        data-holiday-header=""
        className="sticky top-0 z-20 border-b border-ds-border-subtle bg-ds-header/95 backdrop-blur supports-[backdrop-filter]:bg-ds-header/88"
      >
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-2 py-2.5 lg:flex lg:min-h-16">
            <div className="order-1 flex min-w-0 items-center gap-2.5">
              <span className="relative inline-flex shrink-0">
                {league.logo_url ? (
                  <img src={league.logo_url} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover ring-1 ring-ds-gold/75 shadow-[0_4px_14px_-4px_rgba(200,170,110,0.55)]" />
                ) : (
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center bg-gradient-to-b from-[#f0e6d2] via-[#c8aa6e] to-[#785a28] p-[1.5px] ds-hex-shield drop-shadow-[0_4px_10px_rgba(200,170,110,0.42)]" aria-hidden="true">
                    <span className="flex h-full w-full items-center justify-center bg-gradient-to-b from-[#173049] via-[#0d1c30] to-[#0a2326] font-[var(--font-display)] text-xs font-bold tracking-wider text-ds-gold-bright ds-hex-shield">
                      {league.name.slice(0, 2).toUpperCase()}
                    </span>
                  </span>
                )}
                <HolidayLogoAccessory />
              </span>
              <Dialog.Root open={switching} onOpenChange={setSwitching}>
                <Dialog.Trigger className="ds-interactive ds-btn-secondary flex min-h-11 min-w-0 items-center gap-1.5 rounded-xl border border-ds-gold/35 bg-ds-secondary px-3 text-sm font-bold text-ds-text hover:border-ds-gold/65 hover:bg-ds-secondary-hover lg:hidden">
                  <span className="truncate">{league.name}</span>
                  <span aria-hidden="true" className="text-ds-gold/70">·</span>
                  <span className="truncate text-ds-accent-soft">{selectedSeason?.name ?? t('season.label')}</span>
                  <span aria-hidden="true" className="shrink-0 text-xs text-ds-gold">▾</span>
                </Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Overlay className="themed-overlay fixed inset-0 z-40 bg-black/75 backdrop-blur-[3px]" />
                  <Dialog.Content aria-describedby={undefined} className="themed-dialog ds-card-elevated fixed inset-x-0 bottom-0 z-50 grid gap-4 rounded-t-2xl border-t border-ds-gold/45 bg-ds-elevated p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-ds-text shadow-2xl">
                    <Dialog.Title className="ds-section-title wrap-anywhere pr-12">{league.name}</Dialog.Title>
                    <Dialog.Close aria-label={t('common.close')} className="ds-interactive ds-btn-secondary absolute right-3 top-3 grid size-11 place-items-center rounded-xl border border-ds-border-elevated bg-ds-secondary text-lg font-bold text-ds-text hover:border-ds-gold/65 hover:bg-ds-secondary-hover">×</Dialog.Close>
                    <LeagueSelector />
                    {!globalManagement && <SeasonSelector />}
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>
              <span className="hidden lg:block truncate font-[var(--font-display)] text-lg font-bold tracking-tight text-ds-gold-bright">{league.name}</span>
            </div>
            <div className="order-3 col-span-2 hidden lg:flex min-w-0 items-center gap-2 lg:order-2 lg:ml-auto">
              <LeagueSelector />
              {globalManagement
                ? <span className="inline-flex min-h-11 items-center rounded-xl border border-ds-gold/45 bg-ds-elevated px-3.5 text-sm font-bold text-ds-gold-bright">{t('workspace.globalGroup')}</span>
                : <SeasonSelector />}
            </div>
            <div className="order-2 flex shrink-0 items-center gap-2 lg:order-3">
              <div className="hidden lg:block"><LanguageSwitcher /></div>
              {user ? (
                <ProfileMenu />
              ) : (
                <NavLink to={leaguePath('/login')} className="ds-interactive ds-btn-secondary inline-flex min-h-11 min-w-11 justify-center items-center rounded-xl border border-ds-gold/45 bg-ds-secondary px-3 text-sm font-bold text-ds-gold-bright hover:border-ds-gold/75 hover:bg-ds-secondary-hover sm:inline-flex">
                  <span className="sr-only sm:not-sr-only">{t('auth.signIn')}</span>
                  <svg aria-hidden className="sm:hidden" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1"><circle cx="12" cy="7" r="4" /><path d="M4 22v-2a8 8 0 0 1 16 0v2" /></svg>
                </NavLink>
              )}
            </div>
          </div>
          <nav aria-label={t('nav.primary')} className="hidden gap-1.5 overflow-x-auto pb-3 pt-0.5 lg:flex">
            {navItems.map((item) => {
              const standingsAlias = item.to === '/standings' && location.pathname === leaguePath('/rankings')
              return (
                <NavLink
                  key={item.to}
                  to={itemPath(item)}
                  onClick={item.to === '/' && location.pathname === itemPath(item) ? returnHome : undefined}
                  end={'end' in item ? item.end : undefined}
                  className={({ isActive }) => `${navClassName(isActive || standingsAlias)} gap-2`}
                  data-holiday-nav-item={
                    (item.to === '/'
                      ? location.pathname === itemPath(item)
                      : location.pathname.startsWith(itemPath(item)) || standingsAlias)
                      ? 'active'
                      : 'inactive'
                  }
                >
                  {({ isActive }) => (
                    <>
                      <HolidayNavIcon
                        slot={item.to}
                        active={isActive || standingsAlias}
                        className="h-4.5 w-4.5 shrink-0"
                        fallback={null}
                      />
                      <span>{t(item.desktopKey)}</span>
                    </>
                  )}
                </NavLink>
              )
            })}
            <button
              type="button"
              onClickCapture={e => { moreTrigger.current = e.currentTarget }}
              data-holiday-nav-item={moreOpen || moreActive ? 'active' : 'inactive'}
              className={`${navClassName(moreOpen || moreActive)} gap-2`}
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen(!moreOpen)}
            >
              <HolidayNavIcon slot="more" active={moreOpen || moreActive} className="h-4.5 w-4.5 shrink-0" fallback={null} />
              <span>{t('nav.more')}</span>
            </button>
            {isAdmin ? (
              <button
                ref={manageTrigger}
                type="button"
                data-holiday-nav-item={manageActive || manageOpen ? 'active' : 'inactive'}
                className={navClassName(manageActive || manageOpen)}
                aria-expanded={manageOpen}
                aria-controls={manageOpen ? 'desktop-manage-menu' : undefined}
                onKeyDown={event => { if (manageOpen) closeOnEscape(event, closeManage) }}
                onClick={() => setManageOpen((open) => !open)}
              >
                {t('nav.manage')}
                <span aria-hidden="true" className="ml-1.5 text-xs">▾</span>
              </button>
            ) : null}
          </nav>
        </div>
        {isAdmin && manageOpen ? (
          <>
            <div aria-hidden="true" className="fixed inset-0 z-20 hidden lg:block" onClick={closeManage} />
            <div
              id="desktop-manage-menu"
              ref={managePanel}
              onKeyDown={event => closeOnEscape(event, closeManage)}
              onBlur={event => { if (leavesPanel(event, manageTrigger.current)) setManageOpen(false) }}
              className="themed-popover ds-card-elevated absolute right-4 top-full z-30 hidden max-h-[calc(100dvh-var(--league-header-height,8rem)-1rem)] w-[min(46rem,calc(100vw-2rem))] overflow-y-auto rounded-b-2xl border border-ds-gold/40 bg-ds-elevated p-3 text-ds-text lg:block"
            >
              <ManageLinks onNavigate={closeManage} />
            </div>
          </>
        ) : null}
        <HolidayHeaderTrim />
      </header>

      <main id="league-main" ref={main} tabIndex={-1} className="mx-auto max-w-5xl px-4 pt-5 pb-[calc(var(--league-nav-height,4.5rem)+1.5rem)] sm:px-6 sm:pt-6">
        {showLogoWarning && (
          <div role="status" className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-amber-400/50 bg-[#251E12] px-4 py-3 text-sm text-amber-100">
            <p className="flex-1">{t('leagueCreate.logoUploadFailed')}</p>
            <Link to={leaguePath('/setup?section=settings&logoWarning=1#league-logo')} className="inline-flex min-h-11 items-center font-bold text-amber-200 underline underline-offset-4">{t('leagueCreate.retryLogo')}</Link>
            <button type="button" onClick={() => setParams(previous => {
              const next = new URLSearchParams(previous)
              next.delete('logoWarning')
              return next
            }, { replace: true })} className="ds-interactive min-h-11 rounded-xl border border-ds-border bg-ds-secondary px-3.5 font-bold text-ds-text hover:bg-ds-secondary-hover">{t('common.close')}</button>
          </div>
        )}
        <Outlet />
      </main>

      <nav
        ref={bottomNav}
        data-holiday-bottom-nav=""
        aria-label={t('nav.primary')}
        className="fixed inset-x-0 bottom-0 z-20 border-t border-ds-border-subtle bg-ds-header/96 px-1 pb-[max(0.4rem,env(safe-area-inset-bottom))] pt-0 backdrop-blur lg:hidden"
      >
        <HolidayBottomNavTrim />
        <div className="mx-auto flex max-w-lg items-stretch justify-between gap-0">
          {mobilePrimaryItems.map((item) => {
            const standingsAlias = item.to === '/standings' && location.pathname === leaguePath('/rankings')
            const isItemActive = item.to === '/'
              ? location.pathname === itemPath(item)
              : location.pathname.startsWith(itemPath(item)) || standingsAlias
            return (
              <NavLink
                key={item.to}
                to={itemPath(item)}
                onClick={item.to === '/' && location.pathname === itemPath(item) ? returnHome : undefined}
                end={'end' in item ? item.end : undefined}
                data-holiday-nav-item={isItemActive ? 'active' : 'inactive'}
                className={({ isActive }) => navClassName(isActive || standingsAlias, true)}
              >
                {({ isActive }) => (
                  <>
                    <NavIcon to={item.to} active={isActive || standingsAlias} mobile />
                    <span className="max-w-full [overflow-wrap:anywhere]">{t(item.labelKey)}</span>
                  </>
                )}
              </NavLink>
            )
          })}
          <button
            onClickCapture={e => { moreTrigger.current = e.currentTarget }}
            type="button"
            data-holiday-nav-item={moreActive || moreOpen ? 'active' : 'inactive'}
            className={navClassName(moreActive || moreOpen, true)}
            aria-expanded={moreOpen}
            aria-controls={moreOpen ? 'mobile-more-menu' : undefined}
            onKeyDown={event => { if (moreOpen) closeOnEscape(event, closeMore) }}
            onClick={() => {
              if (!moreOpen) setMobileManageOpen(isAdmin && manageActive)
              setMoreOpen(!moreOpen)
            }}
          >
            <MoreIcon active={moreActive || moreOpen} />
            <span>{t('nav.more')}</span>
          </button>
        </div>
      </nav>

      {moreOpen ? (
        <>
          <div aria-hidden="true" className="fixed inset-0 z-20 bg-black/65 backdrop-blur-[2px]" onClick={closeMore} />
          <div
            id="mobile-more-menu"
            ref={morePanel}
            onKeyDown={event => closeOnEscape(event, closeMore)}
            onBlur={event => { if (leavesPanel(event, moreTrigger.current)) setMoreOpen(false) }}
            className="themed-popover ds-card-elevated fixed inset-x-3 bottom-[calc(var(--league-nav-height,4.5rem)+0.5rem)] z-30 mx-auto max-h-[calc(100dvh-var(--league-nav-height,4.5rem)-1rem)] max-w-sm overflow-y-auto overscroll-contain rounded-2xl border border-ds-gold/40 bg-ds-elevated p-2.5 text-ds-text lg:bottom-auto lg:top-[var(--league-header-height)]"
          >
            {user ? (
              <div className="mb-1 border-b border-ds-border-subtle pb-1">
                <NavLink to={leaguePath('/me?tab=overview')} onClick={closeMore} className="ds-interactive flex min-h-12 items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold text-ds-text hover:bg-ds-secondary focus-visible:ring-2 focus-visible:ring-ds-accent">
                  <NavIcon to="/account" />{t('me.title')}
                </NavLink>
              </div>
            ) : (
              <NavLink to={leaguePath('/login')} onClick={closeMore} className="ds-interactive flex min-h-12 items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold text-ds-text hover:bg-ds-secondary">
                <span aria-hidden="true">↳</span>{t('auth.signIn')}
              </NavLink>
            )}
            {isAdmin && showRosterShortcut && (
              <Link to={leaguePath('/setup?section=roster')} onClick={closeMore} className="ds-interactive flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-bold text-ds-accent underline underline-offset-4 hover:bg-ds-secondary">
                <SetupSectionIcon section="roster" />{t('workspace.sections.roster')}
              </Link>
            )}
            {mobileMoreItems.map((item) => (
              <NavLink
                key={item.to}
                to={itemPath(item)}
                onClick={closeMore}
                className={({ isActive }) =>
                  `ds-interactive flex min-h-12 items-center gap-3 rounded-xl border px-4 py-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-accent ${
                    isActive
                      ? 'border-ds-accent/80 bg-ds-secondary text-ds-accent'
                      : 'border-transparent text-ds-text hover:bg-ds-secondary'
                  }`
                }
              >
                <NavIcon to={item.to} />
                {t(item.labelKey)}
              </NavLink>
            ))}
            <QuickThemeSwitcher />
            <div className="my-1 flex items-center justify-between gap-2 rounded-xl border border-ds-border-subtle bg-ds-surface px-3.5 py-2 text-sm font-semibold text-ds-text">
              <span>{t('language.label')}</span>
              <LanguageSwitcher />
            </div>
            {isAdmin && (
              <div className="mb-1 border-b border-ds-border-subtle pb-1">
                <button
                  type="button"
                  className={`ds-interactive flex min-h-12 w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-bold ${manageActive || mobileManageOpen ? 'bg-ds-secondary text-ds-accent' : 'text-ds-text hover:bg-ds-secondary'}`}
                  aria-expanded={mobileManageOpen}
                  aria-controls="mobile-manage-menu"
                  onClick={() => setMobileManageOpen((open) => !open)}
                >
                  <NavIcon to="/setup" />
                  <span className="flex-1">{t('nav.manage')}</span>
                  <span aria-hidden="true">{mobileManageOpen ? '▴' : '▾'}</span>
                </button>
                {mobileManageOpen ? (
                  <div id="mobile-manage-menu" className="mt-1 border-l-2 border-ds-border/70 pl-2">
                    <ManageLinks onNavigate={closeMore} />
                  </div>
                ) : null}
              </div>
            )}
            {user && (
              <button type="button" onClick={() => void signOut()} className="ds-interactive flex min-h-12 w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-bold text-[#F87171] hover:bg-[#F87171]/15">
                <span aria-hidden="true">↪</span>{t('auth.signOut')}
              </button>
            )}
          </div>
        </>
      ) : null}
    </div>
    </LeagueHolidayThemeProvider>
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
          <p className="mb-1.5 break-words px-3 text-xs font-bold uppercase tracking-wider text-ds-accent">{group.label}</p>
          <ul className="space-y-1">
            {group.items.map(item => (
              <li key={item.to}>
                <Link
                  to={leaguePath(item.to)}
                  onClick={onNavigate}
                  aria-current={item.active ? 'page' : undefined}
                  className={`ds-interactive flex min-h-11 items-center gap-2.5 rounded-xl border px-3 py-2 text-sm font-semibold ${
                    item.active
                      ? 'border-ds-accent/80 bg-ds-secondary font-bold text-ds-accent'
                      : 'border-transparent text-ds-text hover:bg-ds-secondary'
                  }`}
                >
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

function MoreIcon({ active = false }: { active?: boolean }) {
  const fallback = (
    <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="5" cy="12" r="1.75" />
      <circle cx="12" cy="12" r="1.75" />
      <circle cx="19" cy="12" r="1.75" />
    </svg>
  )
  return <HolidayNavIcon slot="more" active={active} className="h-6 w-6" fallback={fallback} />
}

function DefaultNavIcon({ to }: { to: string }) {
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
    case '/admin/themes':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l2.2 4.8L19 10l-4.8 2.2L12 17l-2.2-4.8L5 10l4.8-2.2L12 3z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 16l.9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16z" />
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

function NavIcon({ to, active = false, mobile = false }: { to: string; active?: boolean; mobile?: boolean }) {
  return (
    <HolidayNavIcon
      slot={to as HolidayNavIconSlot}
      active={active}
      className={mobile ? 'h-6 w-6' : 'h-5 w-5'}
      fallback={<DefaultNavIcon to={to} />}
    />
  )
}
