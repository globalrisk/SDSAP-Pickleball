// @vitest-environment jsdom
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { EMPTY_RANKING_HONORS, type RankingHonors } from '../lib/rankingHonors'
import { TournamentRecap } from './TournamentRecap'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}))

vi.mock('../context/LeagueContext', () => ({
  useLeague: () => ({ league: { id: 'league' }, leaguePath: (path: string) => path }),
}))

vi.mock('../features/holiday-theme', () => ({
  HolidayAvatarAccessory: () => null,
}))

const baseProps = {
  player: { id: 'p1', name: 'Tama Tùng' },
  avatarUrl: null,
  rank: null,
  teamRank: false,
  stats: { wins: 0, losses: 0, played: 0 },
  personal: { done: 0, total: 7, percent: 0 },
}

function renderRecap(honors?: RankingHonors) {
  const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  const host = document.createElement('div')
  const root = createRoot(host)
  flushSync(() =>
    root.render(
      <MemoryRouter>
        <TournamentRecap {...baseProps} honors={honors} />
      </MemoryRouter>,
    ),
  )
  return {
    host,
    cleanup: () => {
      root.unmount()
      canvas.mockRestore()
    },
  }
}

it('shows the pickleball court backdrop when the player has no active honor animation', () => {
  const { host, cleanup } = renderRecap({
    ...EMPTY_RANKING_HONORS,
    byPlayerId: {
      other: { podium: { kind: 'top1', count: 2, stage: 2 }, streak: null },
    },
  })
  try {
    expect(host.querySelector('svg[viewBox="0 0 220 100"]')).toBeTruthy()
    expect(host.querySelector('[data-holiday-recap-banner]')).toBeTruthy()
    expect(host.querySelector('[data-recap-honor]')).toBeNull()
    expect(host.querySelector('[data-honor-portrait]')).toBeNull()
    expect(host.querySelector('[data-on-fire-stage]')).toBeNull()
  } finally {
    cleanup()
  }
})

it('replaces the pickleball court with the player portrait and fire animation when honored', () => {
  const { host, cleanup } = renderRecap({
    ...EMPTY_RANKING_HONORS,
    byPlayerId: {
      p1: {
        podium: { kind: 'top3', stage: 2 },
        streak: { count: 5, stage: 2 },
      },
    },
  })
  try {
    expect(host.querySelector('svg[viewBox="0 0 220 100"]')).toBeNull()
    expect(host.querySelector('[data-holiday-recap-banner]')).toBeNull()
    expect(host.querySelector('[data-recap-honor="true"]')).toBeTruthy()
    expect(host.querySelector('[data-honor-portrait="top3"][data-portrait-stage="2"]')).toBeTruthy()
    expect(host.querySelector('[data-on-fire-stage="2"]')).toBeTruthy()
  } finally {
    cleanup()
  }
})

it('shows the executioner animation when the player holds only the executioner honor', () => {
  const { host, cleanup } = renderRecap({
    ...EMPTY_RANKING_HONORS,
    executioner: { playerId: 'p1', count: 3, stage: 3 },
  })
  try {
    expect(host.querySelector('svg[viewBox="0 0 220 100"]')).toBeNull()
    expect(host.querySelector('[data-recap-honor="true"]')).toBeTruthy()
    expect(host.querySelector('[data-honor-portrait="executioner"][data-portrait-stage="3"]')).toBeTruthy()
    expect(host.querySelector('[data-on-fire-stage]')).toBeNull()
  } finally {
    cleanup()
  }
})

it('shows the on-fire animation when the player only has an active win streak', () => {
  const { host, cleanup } = renderRecap({
    ...EMPTY_RANKING_HONORS,
    byPlayerId: {
      p1: {
        podium: null,
        streak: { count: 4, stage: 1 },
      },
    },
  })
  try {
    expect(host.querySelector('svg[viewBox="0 0 220 100"]')).toBeNull()
    expect(host.querySelector('[data-recap-honor="true"]')).toBeTruthy()
    expect(host.querySelector('[data-honor-portrait]')).toBeNull()
    expect(host.querySelector('[data-on-fire-stage="1"]')).toBeTruthy()
  } finally {
    cleanup()
  }
})
