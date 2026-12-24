export interface PrimaryNavItem {
  readonly to: '/' | '/live' | '/standings' | '/matches' | '/rankings' | '/bets'
  readonly labelKey: string
  readonly desktopKey: string
  readonly end?: boolean
}

export const PRIMARY_NAV_ITEMS: readonly PrimaryNavItem[] = [
  { to: '/', labelKey: 'nav.home', desktopKey: 'nav.home', end: true },
  { to: '/live', labelKey: 'nav.live', desktopKey: 'nav.live' },
  { to: '/matches', labelKey: 'nav.matches', desktopKey: 'nav.matches' },
  { to: '/standings', labelKey: 'ux.tables', desktopKey: 'ux.tables' },
]

export function visiblePrimaryNavItems(_isTeamDuelSeason: boolean): readonly PrimaryNavItem[] {
  return PRIMARY_NAV_ITEMS
}
