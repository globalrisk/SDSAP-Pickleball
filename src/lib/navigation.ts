export interface PrimaryNavItem {
  readonly to: '/' | '/live' | '/standings' | '/matches' | '/rankings' | '/bets'
  readonly labelKey: string
  readonly desktopKey: string
  readonly end?: boolean
}

export const PRIMARY_NAV_ITEMS: readonly PrimaryNavItem[] = [
  { to: '/', labelKey: 'nav.home', desktopKey: 'nav.dashboard', end: true },
  { to: '/live', labelKey: 'nav.live', desktopKey: 'nav.live' },
  { to: '/standings', labelKey: 'nav.standings', desktopKey: 'nav.standings' },
  { to: '/matches', labelKey: 'nav.matches', desktopKey: 'nav.matches' },
  { to: '/rankings', labelKey: 'nav.rankings', desktopKey: 'nav.rankings' },
  { to: '/bets', labelKey: 'bets.title', desktopKey: 'bets.title' },
]

export function visiblePrimaryNavItems(isTeamDuelSeason: boolean): readonly PrimaryNavItem[] {
  if (!isTeamDuelSeason) return PRIMARY_NAV_ITEMS
  return PRIMARY_NAV_ITEMS.filter((item) => item.to !== '/standings')
}
