// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../../i18n'
import { ConfirmationProvider } from '../../components/ConfirmationProvider'
import {
  BettingKingEmblem,
  ExclusiveHairlineFrame,
  ExclusiveHonorTags,
  ExclusiveRankMedallion,
  ExclusiveShaderBackdrop,
} from '../../components/ExclusiveHonorFx'
import { MatchCardTrim, MatchHonorBackdrop, MatchPlayerRow } from '../../components/MatchHonorFx'
import { PlayerProfileHero } from '../../components/PlayerProfileHero'
import { AppLoadingScreen, LoadingPanel } from '../../components/ui'
import { getExclusiveHonorTheme } from '../../lib/rankingHonors'
import {
  ACTIVE_HOLIDAY_THEME_STORAGE_KEY,
  AdminHolidayThemesPage,
  HolidayAvatarAccessory,
  HolidayBottomNavTrim,
  HolidayHeaderTrim,
  HolidayLogoAccessory,
  HolidayNavIcon,
  LeagueHolidayThemeProvider,
  PlayerThemeSettings,
  QuickThemeSwitcher,
  readCachedHolidayTheme,
  resolveAvailableHolidayThemes,
  resolveEffectiveHolidayTheme,
  writeCachedHolidayTheme,
  type PlayerHolidayThemeState,
} from './index'
import * as api from './api'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let mockAuth = {
  user: { id: 'user-1', email: 'player@example.test' } as { id: string; email: string } | null,
  isAdmin: false,
}

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => mockAuth,
}))

vi.mock('../../context/LeagueContext', () => ({
  useLeague: () => ({
    league: { id: 'league-1', slug: 'sdsap', name: 'SDSAP Main', status: 'active' },
    leagues: [
      { id: 'league-1', slug: 'sdsap', name: 'SDSAP Main', status: 'active' },
      { id: 'league-2', slug: 'weekend', name: 'Weekend Club', status: 'active' },
    ],
    leaguePath: (path: string) => `/leagues/sdsap${path}`,
  }),
}))

let root: Root | null = null
let container: HTMLDivElement | null = null

async function flush() {
  for (let i = 0; i < 4; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 15))
    })
  }
}

function mount(node: React.ReactNode) {
  container = document.createElement('div')
  document.body.appendChild(container)
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  root = createRoot(container)
  act(() => {
    root!.render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ConfirmationProvider>{node}</ConfirmationProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    )
  })
  return container
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
  mockAuth = {
    user: { id: 'user-1', email: 'player@example.test' },
    isAdmin: false,
  }
  delete document.documentElement.dataset.holidayTheme
  window.localStorage.removeItem(ACTIVE_HOLIDAY_THEME_STORAGE_KEY)
})

afterEach(() => {
  if (root) {
    act(() => root!.unmount())
    root = null
  }
  if (container) {
    container.remove()
    container = null
  }
  delete document.documentElement.dataset.holidayTheme
  window.localStorage.removeItem(ACTIVE_HOLIDAY_THEME_STORAGE_KEY)
  vi.restoreAllMocks()
})

describe('holiday theme registry & resolution', () => {
  it('filters granted keys to registered themes without duplicates', () => {
    const resolved = resolveAvailableHolidayThemes(['christmas', 'unknown_removed', 'christmas'])
    expect(resolved.map((item) => item.id)).toEqual(['christmas'])
  })

  it('falls back to null when active theme is revoked or unregistered', () => {
    expect(
      resolveEffectiveHolidayTheme({ activeTheme: 'christmas', grantedThemes: [] }),
    ).toBeNull()
    expect(
      resolveEffectiveHolidayTheme({ activeTheme: 'removed_holiday', grantedThemes: ['removed_holiday'] }),
    ).toBeNull()
    expect(
      resolveEffectiveHolidayTheme({ activeTheme: 'christmas', grantedThemes: ['christmas'] }),
    ).toBe('christmas')
  })

  it('honors admin local preview override', () => {
    expect(
      resolveEffectiveHolidayTheme({
        activeTheme: null,
        grantedThemes: [],
        adminPreviewTheme: 'christmas',
      }),
    ).toBe('christmas')
  })
})

describe('LeagueHolidayThemeProvider and player switcher', () => {
  it('applies data-holiday-theme, renders custom nav icons, trims, Santa hats, snow, and cleans up on unmount', async () => {
    vi.spyOn(api, 'fetchMyHolidayThemeState').mockResolvedValue({
      playerId: 'p-1',
      grantedThemes: ['christmas'],
      activeTheme: 'christmas',
      reducedEffects: false,
    })

    const el = mount(
      <LeagueHolidayThemeProvider>
        <HolidayHeaderTrim />
        <HolidayLogoAccessory />
        <HolidayAvatarAccessory size="md" />
        <HolidayBottomNavTrim />
        <HolidayNavIcon slot="/" active fallback={<span data-testid="fallback-home" />} />
        <HolidayNavIcon slot="/live" fallback={<span data-testid="fallback-live" />} />
        <HolidayNavIcon slot="/matches" fallback={<span data-testid="fallback-matches" />} />
        <HolidayNavIcon slot="/standings" fallback={<span data-testid="fallback-standings" />} />
        <HolidayNavIcon slot="more" fallback={<span data-testid="fallback-more" />} />
        <PlayerThemeSettings />
        <QuickThemeSwitcher />
      </LeagueHolidayThemeProvider>,
    )
    await flush()

    expect(document.documentElement.dataset.holidayTheme).toBe('christmas')
    expect(el.querySelector('[data-testid="christmas-lights"]')).not.toBeNull()
    expect(el.querySelector('[data-testid="christmas-logo-hat"]')).not.toBeNull()
    expect(el.querySelector('[data-testid="christmas-avatar-hat"]')).not.toBeNull()
    expect(el.querySelector('[data-testid="christmas-bottom-trim"]')).not.toBeNull()
    expect(el.querySelector('[data-testid="christmas-snow"]')).not.toBeNull()
    expect(el.querySelector('[data-holiday-icon="christmas-home"]')).not.toBeNull()
    expect(el.querySelector('[data-holiday-icon="christmas-live"]')).not.toBeNull()
    expect(el.querySelector('[data-holiday-icon="christmas-matches"]')).not.toBeNull()
    expect(el.querySelector('[data-holiday-icon="christmas-standings"]')).not.toBeNull()
    expect(el.querySelector('[data-holiday-icon="christmas-more"]')).not.toBeNull()
    expect(el.querySelector('[data-testid="fallback-home"]')).toBeNull()
    expect(el.querySelector('[data-testid="player-theme-settings"]')).not.toBeNull()
    expect(el.querySelector('[data-testid="quick-theme-switcher"]')).not.toBeNull()

    // Unmounting league layout cleans up the global html attribute
    act(() => root!.unmount())
    root = null
    expect(document.documentElement.dataset.holidayTheme).toBeUndefined()
  })

  it('hides theme switchers and uses fallback icons when player has no grants', async () => {
    vi.spyOn(api, 'fetchMyHolidayThemeState').mockResolvedValue({
      playerId: 'p-1',
      grantedThemes: [],
      activeTheme: null,
      reducedEffects: false,
    })

    const el = mount(
      <LeagueHolidayThemeProvider>
        <HolidayHeaderTrim />
        <HolidayBottomNavTrim />
        <HolidayNavIcon slot="/" fallback={<span data-testid="fallback-home" />} />
        <PlayerThemeSettings />
        <QuickThemeSwitcher />
      </LeagueHolidayThemeProvider>,
    )
    await flush()

    expect(document.documentElement.dataset.holidayTheme).toBeUndefined()
    expect(el.querySelector('[data-testid="christmas-lights"]')).toBeNull()
    expect(el.querySelector('[data-testid="christmas-bottom-trim"]')).toBeNull()
    expect(el.querySelector('[data-testid="fallback-home"]')).not.toBeNull()
    expect(el.querySelector('[data-testid="player-theme-settings"]')).toBeNull()
    expect(el.querySelector('[data-testid="quick-theme-switcher"]')).toBeNull()
  })

  it('lets a granted player choose Christmas and toggle festive animations', async () => {
    vi.spyOn(api, 'fetchMyHolidayThemeState').mockResolvedValue({
      playerId: 'p-1',
      grantedThemes: ['christmas'],
      activeTheme: null,
      reducedEffects: false,
    })
    const saveSpy = vi.spyOn(api, 'saveMyHolidayTheme').mockImplementation(async ({ themeKey, reducedEffects }) => ({
      playerId: 'p-1',
      grantedThemes: ['christmas'],
      activeTheme: themeKey,
      reducedEffects: reducedEffects ?? false,
    }))

    const el = mount(
      <LeagueHolidayThemeProvider>
        <PlayerThemeSettings />
      </LeagueHolidayThemeProvider>,
    )
    await flush()

    const radios = Array.from(el.querySelectorAll<HTMLButtonElement>('[role="radio"]'))
    expect(radios).toHaveLength(2)
    expect(radios[0].getAttribute('aria-checked')).toBe('true')
    expect(radios[1].getAttribute('aria-checked')).toBe('false')

    await act(async () => {
      radios[1].click()
    })
    await flush()

    expect(saveSpy).toHaveBeenCalledWith({ themeKey: 'christmas', reducedEffects: false })
    expect(document.documentElement.dataset.holidayTheme).toBe('christmas')

    const effectsSwitch = el.querySelector<HTMLButtonElement>('[role="switch"]')
    expect(effectsSwitch).not.toBeNull()
    await act(async () => {
      effectsSwitch!.click()
    })
    await flush()

    expect(saveSpy).toHaveBeenCalledWith({ themeKey: 'christmas', reducedEffects: true })
    expect(el.querySelector('[data-testid="christmas-snow"]')).toBeNull()
  })
})

describe('AdminHolidayThemesPage', () => {
  it('lists players, grants/revokes access, and toggles local admin preview', async () => {
    mockAuth = {
      user: { id: 'admin-1', email: 'admin@example.test' },
      isAdmin: true,
    }
    vi.spyOn(api, 'fetchMyHolidayThemeState').mockResolvedValue({
      playerId: null,
      grantedThemes: [],
      activeTheme: null,
      reducedEffects: false,
    })
    vi.spyOn(api, 'fetchAdminHolidayThemeGrants').mockResolvedValue([
      {
        playerId: 'p-1',
        name: 'Alice',
        status: 'active',
        avatarUrl: null,
        hasAccount: true,
        leagueIds: ['league-1'],
        grantedThemes: ['christmas'],
        activeTheme: 'christmas',
      },
      {
        playerId: 'p-2',
        name: 'Bob',
        status: 'active',
        avatarUrl: null,
        hasAccount: false,
        leagueIds: ['league-1'],
        grantedThemes: [],
        activeTheme: null,
      },
    ])
    const grantSpy = vi.spyOn(api, 'grantHolidayThemeToPlayers').mockResolvedValue(1)
    const revokeSpy = vi.spyOn(api, 'revokeHolidayThemeFromPlayers').mockResolvedValue(1)

    const el = mount(
      <LeagueHolidayThemeProvider>
        <AdminHolidayThemesPage />
      </LeagueHolidayThemeProvider>,
    )
    await flush()

    expect(el.textContent).toContain('Alice')
    expect(el.textContent).toContain('Bob')

    // Local admin preview applies christmas theme immediately
    const previewBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Preview theme'),
    )
    expect(previewBtn).toBeDefined()
    await act(async () => {
      previewBtn!.click()
    })
    await flush()
    expect(document.documentElement.dataset.holidayTheme).toBe('christmas')

    // Click Grant on Bob's row
    const grantButtons = Array.from(el.querySelectorAll('button')).filter(
      (b) => b.textContent?.trim() === 'Grant',
    )
    expect(grantButtons).toHaveLength(1)
    await act(async () => {
      grantButtons[0].click()
    })
    await flush()
    expect(grantSpy).toHaveBeenCalledWith('christmas', ['p-2'])

    // Click Revoke on Alice's row
    const revokeButtons = Array.from(el.querySelectorAll('button')).filter(
      (b) => b.textContent?.trim() === 'Revoke',
    )
    expect(revokeButtons).toHaveLength(1)
    await act(async () => {
      revokeButtons[0].click()
    })
    await flush()
    expect(revokeSpy).toHaveBeenCalledWith('christmas', ['p-1'])
  })
})

describe('Theme-aware loading screens and panels', () => {
  it('renders bespoke Christmas LoadingPanel and AppLoadingScreen and persists cached theme hint', async () => {
    vi.spyOn(api, 'fetchMyHolidayThemeState').mockResolvedValue({
      playerId: 'p-1',
      grantedThemes: ['christmas'],
      activeTheme: 'christmas',
      reducedEffects: false,
    })

    const el = mount(
      <LeagueHolidayThemeProvider>
        <LoadingPanel label="Loading rankings…" />
        <AppLoadingScreen label="Loading…" />
      </LeagueHolidayThemeProvider>,
    )
    await flush()

    expect(el.querySelector('[data-holiday-loading="christmas-panel"]')).not.toBeNull()
    expect(el.querySelector('[data-holiday-loading="christmas-screen"]')).not.toBeNull()
    expect(el.textContent).toContain('Loading rankings…')
    expect(readCachedHolidayTheme()).toBe('christmas')
  })

  it('uses explicit themeId on AppLoadingScreen before provider mounts and ignores unknown cached keys', () => {
    window.localStorage.setItem(ACTIVE_HOLIDAY_THEME_STORAGE_KEY, 'removed-theme')
    expect(readCachedHolidayTheme()).toBeNull()

    writeCachedHolidayTheme('christmas')
    expect(readCachedHolidayTheme()).toBe('christmas')

    const el = mount(<AppLoadingScreen label="Loading…" themeId="christmas" />)
    expect(el.querySelector('[data-holiday-loading="christmas-screen"]')).not.toBeNull()
    expect(el.textContent).toContain('SDSAP Pickleball')
    expect(el.textContent).toContain('Loading…')
  })

  it('keeps cached Christmas theme and loader active during hydration without flashing default or wiping cache', async () => {
    writeCachedHolidayTheme('christmas')

    let resolveTheme!: (value: PlayerHolidayThemeState) => void
    vi.spyOn(api, 'fetchMyHolidayThemeState').mockImplementation(
      () => new Promise((resolve) => { resolveTheme = resolve }),
    )

    const el = mount(
      <LeagueHolidayThemeProvider>
        <LoadingPanel label="Loading matches…" />
      </LeagueHolidayThemeProvider>,
    )

    // While fetchMyHolidayThemeState is still pending (placeholderData active),
    // Christmas must stay applied and localStorage must NOT be cleared.
    expect(document.documentElement.dataset.holidayTheme).toBe('christmas')
    expect(el.querySelector('[data-holiday-loading="christmas-panel"]')).not.toBeNull()
    expect(readCachedHolidayTheme()).toBe('christmas')

    // Once authoritative server state arrives with no theme (e.g. revoked), cleanly revert and clear cache.
    resolveTheme({
      playerId: 'p-1',
      grantedThemes: [],
      activeTheme: null,
      reducedEffects: false,
    })
    await flush()

    expect(document.documentElement.dataset.holidayTheme).toBeUndefined()
    expect(el.querySelector('[data-holiday-loading="christmas-panel"]')).toBeNull()
    expect(readCachedHolidayTheme()).toBeNull()
  })
})

describe('Minimalist dark theme', () => {
  it('resolves minimalist when granted and falls back to null when ungranted', () => {
    const available = resolveAvailableHolidayThemes(['christmas', 'minimalist', 'minimalist'])
    expect(available.map((item) => item.id)).toEqual(['christmas', 'minimalist'])
    expect(resolveEffectiveHolidayTheme({ activeTheme: 'minimalist', grantedThemes: [] })).toBeNull()
    expect(resolveEffectiveHolidayTheme({ activeTheme: 'minimalist', grantedThemes: ['minimalist'] })).toBe('minimalist')
  })

  it('applies minimalist theme, renders calm loaders, hides festive animation toggle, and replaces honor shaders with subtle text', async () => {
    vi.spyOn(api, 'fetchMyHolidayThemeState').mockResolvedValue({
      playerId: 'p-1',
      grantedThemes: ['minimalist'],
      activeTheme: 'minimalist',
      reducedEffects: false,
    })

    const honorEntry = {
      podium: { kind: 'top1' as const, count: 2, stage: 2 as const },
      streak: { count: 4, stage: 2 as const },
    }
    const honorTheme = getExclusiveHonorTheme(honorEntry)
    const sideHonor = {
      hasHonor: true,
      hasSplit: false,
      podiumMode: 1 as const,
      podiumStage: 2 as const,
      topPodiumMode: 1 as const,
      bottomPodiumMode: 0 as const,
      giantSlayerStage: 0 as const,
      frostbiteStage: 0 as const,
      executionerStage: 0 as const,
      fireStage: 2 as const,
      portraits: [{ kind: 'top1' as const, stage: 2 as const }],
      primaryEntry: honorEntry,
    }

    const el = mount(
      <LeagueHolidayThemeProvider>
        <PlayerThemeSettings />
        <LoadingPanel label="Loading matches…" />
        <AppLoadingScreen label="Loading…" />
        <ExclusiveShaderBackdrop entry={honorEntry} />
        <ExclusiveHairlineFrame theme={honorTheme} />
        <ExclusiveHonorTags entry={honorEntry} />
        <ExclusiveRankMedallion rank={1} entry={honorEntry} />
        <BettingKingEmblem stage={3} />
        <MatchHonorBackdrop left={sideHonor} right={sideHonor} />
        <MatchCardTrim left={sideHonor} right={sideHonor} />
        <MatchPlayerRow name="Alice" honor={honorEntry} />
        <PlayerProfileHero
          name="Alice"
          subtitle="#1 · Gold"
          honorOverride={honorEntry}
          executionerStage={2}
          executionerCount={3}
        />
      </LeagueHolidayThemeProvider>,
    )
    await flush()

    expect(document.documentElement.dataset.holidayTheme).toBe('minimalist')
    expect(readCachedHolidayTheme()).toBe('minimalist')

    // Calm minimalist loading states without festive toggle
    expect(el.querySelector('[data-holiday-loading="minimalist-panel"]')).not.toBeNull()
    expect(el.querySelector('[data-holiday-loading="minimalist-screen"]')).not.toBeNull()
    expect(el.querySelector('[role="switch"]')).toBeNull()

    // Shader canvases, portrait backdrops, gleams, and BettingKingEmblem are suppressed
    expect(el.querySelector('[data-honor-portrait]')).toBeNull()
    expect(el.querySelector('[data-on-fire-stage]')).toBeNull()
    expect(el.querySelector('.honor-edge-gleam')).toBeNull()
    expect(el.querySelector('canvas')).toBeNull()

    // Honors remain readable as subtle text tags
    const subtleHonors = el.querySelectorAll('[data-honor-subtle="true"]')
    expect(subtleHonors.length).toBeGreaterThanOrEqual(4)
    expect(el.textContent).toContain('Alice')
    expect(el.querySelector('button[title="Switch honor animation"]')).toBeNull()
  })

  it('allows admins to select, preview, and grant minimalist on AdminHolidayThemesPage', async () => {
    mockAuth = {
      user: { id: 'admin-1', email: 'admin@example.test' },
      isAdmin: true,
    }
    vi.spyOn(api, 'fetchMyHolidayThemeState').mockResolvedValue({
      playerId: null,
      grantedThemes: [],
      activeTheme: null,
      reducedEffects: false,
    })
    vi.spyOn(api, 'fetchAdminHolidayThemeGrants').mockResolvedValue([
      {
        playerId: 'p-1',
        name: 'Alice',
        status: 'active',
        avatarUrl: null,
        hasAccount: true,
        leagueIds: ['league-1'],
        grantedThemes: [],
        activeTheme: null,
      },
    ])
    const grantSpy = vi.spyOn(api, 'grantHolidayThemeToPlayers').mockResolvedValue(1)

    const el = mount(
      <LeagueHolidayThemeProvider>
        <AdminHolidayThemesPage />
      </LeagueHolidayThemeProvider>,
    )
    await flush()

    const minimalistPicker = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Minimalist'),
    )
    expect(minimalistPicker).toBeDefined()
    await act(async () => {
      minimalistPicker!.click()
    })
    await flush()

    const previewBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Preview theme'),
    )
    expect(previewBtn).toBeDefined()
    await act(async () => {
      previewBtn!.click()
    })
    await flush()
    expect(document.documentElement.dataset.holidayTheme).toBe('minimalist')

    const grantBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.trim() === 'Grant',
    )
    expect(grantBtn).toBeDefined()
    await act(async () => {
      grantBtn!.click()
    })
    await flush()
    expect(grantSpy).toHaveBeenCalledWith('minimalist', ['p-1'])
  })
})

