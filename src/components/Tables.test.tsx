// @vitest-environment jsdom
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { Tables } from './Tables'
import { RankingPodium } from './RankingPodium'
import type { PlayerRankingRow } from '../types'

const personalMock = vi.fn<() => { player: { id: string; name: string } | undefined; playerId: string | null }>()

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}))
vi.mock('../context/LeagueContext', () => ({
  useLeague: () => ({ league: { id: 'league-1' }, leaguePath: (path: string) => path }),
}))
vi.mock('../context/SeasonContext', () => ({
  useSeason: () => ({ selectedSeason: { id: 'season-1' } }),
}))
vi.mock('../hooks/useBets', () => ({
  useMyPlayerAccount: () => ({ data: { playerId: 'p1' } }),
}))
vi.mock('../hooks/useMatches', () => ({
  useMatches: () => ({ data: [] }),
}))
vi.mock('../hooks/usePlayerPool', () => ({
  usePlayerPool: () => ({ data: [] }),
}))
vi.mock('../hooks/usePersonalPlayer', () => ({
  usePersonalPlayer: () => personalMock(),
}))

const podiumRows: PlayerRankingRow[] = [
  {
    id: 'p1',
    rank: 1,
    name: 'Top Player',
    status: 'active',
    rating: 1750,
    ratingDeviation: 50,
    conservativeRating: 1600,
    matchesPlayed: 15,
    provisional: false,
    volatility: 0.06,
    title: null,
  },
  {
    id: 'p2',
    rank: 2,
    name: 'Runner Up',
    status: 'active',
    rating: 1680,
    ratingDeviation: 55,
    conservativeRating: 1515,
    matchesPlayed: 14,
    provisional: false,
    volatility: 0.06,
    title: null,
  },
]

beforeEach(() => {
  personalMock.mockReturnValue({ player: { id: 'p1', name: 'Top Player' }, playerId: 'p1' })
  if (typeof globalThis.CSS === 'undefined' || typeof globalThis.CSS.escape !== 'function') {
    Object.defineProperty(globalThis, 'CSS', {
      configurable: true,
      value: { escape: (value: string) => value.replace(/([^\w-])/g, '\\$1') },
    })
  }
})

it('jumps to and focuses the #1 podium card on Rankings without removing link tab order', () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  const scrollIntoView = vi.fn()
  const rectSpy = vi
    .spyOn(HTMLElement.prototype, 'getClientRects')
    .mockImplementation(() => [{}] as unknown as DOMRectList)
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: scrollIntoView,
  })

  try {
    flushSync(() =>
      root.render(
        <MemoryRouter initialEntries={['/rankings']}>
          <Routes>
            <Route element={<Tables />}>
              <Route
                path="/rankings"
                element={
                  <RankingPodium
                    rows={podiumRows}
                    mode="rating"
                    meId="p1"
                    playerPath={(id) => `/players/${id}`}
                  />
                }
              />
            </Route>
          </Routes>
        </MemoryRouter>,
      ),
    )

    const podiumCard = host.querySelector<HTMLAnchorElement>('[data-members~="p1"]')
    expect(podiumCard).toBeTruthy()
    expect(podiumCard?.dataset.scrollRow).toBe('p1')
    expect(podiumCard?.hasAttribute('data-podium-card')).toBe(true)
    expect(podiumCard?.dataset.isMe).toBe('true')

    const styleTag = host.querySelector('style')
    expect(styleTag?.textContent).toContain('.tables:has([data-members~="p1"]) .jump-position{display:inline-flex}')
    expect(styleTag?.textContent).toContain(':not([data-podium-card])')

    const jumpBtn = host.querySelector<HTMLButtonElement>('.jump-position')
    expect(jumpBtn).toBeTruthy()
    flushSync(() => jumpBtn!.click())

    expect(document.activeElement).toBe(podiumCard)
    expect(podiumCard?.tabIndex).toBe(0)
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' })
  } finally {
    root.unmount()
    host.remove()
    rectSpy.mockRestore()
  }
})

it('still resolves the personal player on Rankings when not in the selected season roster', () => {
  personalMock.mockReturnValue({ player: undefined, playerId: 'p1' })

  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  const scrollIntoView = vi.fn()
  const rectSpy = vi
    .spyOn(HTMLElement.prototype, 'getClientRects')
    .mockImplementation(() => [{}] as unknown as DOMRectList)
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: scrollIntoView,
  })

  try {
    flushSync(() =>
      root.render(
        <MemoryRouter initialEntries={['/rankings']}>
          <Routes>
            <Route element={<Tables />}>
              <Route
                path="/rankings"
                element={
                  <RankingPodium
                    rows={podiumRows}
                    mode="rating"
                    playerPath={(id) => `/players/${id}`}
                  />
                }
              />
            </Route>
          </Routes>
        </MemoryRouter>,
      ),
    )

    const podiumCard = host.querySelector<HTMLAnchorElement>('[data-members~="p1"]')
    const jumpBtn = host.querySelector<HTMLButtonElement>('.jump-position')
    flushSync(() => jumpBtn!.click())

    expect(document.activeElement).toBe(podiumCard)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
  } finally {
    root.unmount()
    host.remove()
    rectSpy.mockRestore()
  }
})

it('makes non-focusable #1 standings rows focusable and scrolls to them', () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  const scrollIntoView = vi.fn()
  const rectSpy = vi
    .spyOn(HTMLElement.prototype, 'getClientRects')
    .mockImplementation(() => [{}] as unknown as DOMRectList)
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: scrollIntoView,
  })

  try {
    flushSync(() =>
      root.render(
        <MemoryRouter initialEntries={['/standings']}>
          <Routes>
            <Route element={<Tables />}>
              <Route
                path="/standings"
                element={
                  <div data-scroll-row="team-1" data-members="p1 p2">
                    #1 Team Alpha
                  </div>
                }
              />
            </Route>
          </Routes>
        </MemoryRouter>,
      ),
    )

    const row = host.querySelector<HTMLDivElement>('[data-members~="p1"]')
    const jumpBtn = host.querySelector<HTMLButtonElement>('.jump-position')
    flushSync(() => jumpBtn!.click())

    expect(row?.tabIndex).toBe(-1)
    expect(document.activeElement).toBe(row)
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' })
  } finally {
    root.unmount()
    host.remove()
    rectSpy.mockRestore()
  }
})
