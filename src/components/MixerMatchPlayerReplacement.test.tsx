// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import en from '../i18n/locales/en.json'
import viLocale from '../i18n/locales/vi.json'
import { MIXER_PLAN_VERSION, type MixerPlan } from '../lib/mixer'
import type { MatchWithTeams, PoolPlayer, Season } from '../types'

const mocks = vi.hoisted(() => ({
  confirm: vi.fn(),
  mixerBetCount: vi.fn(),
  replaceMixerPlayer: vi.fn(),
  pool: [] as PoolPlayer[],
  matches: [] as MatchWithTeams[],
}))

vi.mock('../lib/confirmation', () => ({ useConfirm: () => mocks.confirm }))
vi.mock('../lib/mixerApi', () => ({
  mixerBetCount: mocks.mixerBetCount,
  replaceMixerPlayer: mocks.replaceMixerPlayer,
}))
vi.mock('../hooks/usePlayerPool', () => ({
  usePlayerPool: () => ({ data: mocks.pool, isError: false }),
}))
vi.mock('../hooks/useMatches', () => ({
  useMatches: () => ({ data: mocks.matches, isError: false }),
}))

import { MixerMatchPlayerReplacement } from './MixerMatchPlayerReplacement'

const pool: PoolPlayer[] = [
  { id: 'p1', name: 'Alice', status: 'active', rating: 1700, rating_deviation: 90, volatility: 0.06, initial_rating: 1700, created_at: '2026-12-01' },
  { id: 'p2', name: 'Bob', status: 'active', rating: 1500, rating_deviation: 90, volatility: 0.06, initial_rating: 1500, created_at: '2026-12-01' },
  { id: 'p3', name: 'Cara', status: 'active', rating: 1500, rating_deviation: 90, volatility: 0.06, initial_rating: 1500, created_at: '2026-12-01' },
  { id: 'p4', name: 'Dan', status: 'active', rating: 1500, rating_deviation: 90, volatility: 0.06, initial_rating: 1500, created_at: '2026-12-01' },
  { id: 'p5', name: 'David', status: 'active', rating: 1300, rating_deviation: 90, volatility: 0.06, initial_rating: 1300, created_at: '2026-12-01' },
  { id: 'p6', name: 'Eve', status: 'active', rating: 1500, rating_deviation: 90, volatility: 0.06, initial_rating: 1500, created_at: '2026-12-01' },
]

const plan: MixerPlan = {
  version: MIXER_PLAN_VERSION,
  rosterIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'],
  settings: {
    courtCount: 1,
    matchCount: 2,
    maxPartnerMeetings: 1,
    maxOpponentMeetings: 1,
    maxMatchProbability: 0.55,
    maxRatingDifference: 250,
  },
  games: [
    { id: 1, round: 1, homePoolPlayerIds: ['p1', 'p2'], awayPoolPlayerIds: ['p3', 'p4'] },
    { id: 2, round: 2, homePoolPlayerIds: ['p1', 'p5'], awayPoolPlayerIds: ['p2', 'p6'] },
  ],
}

const season: Season = {
  id: 'season-1',
  league_id: 'league-1',
  name: 'Free Style',
  status: 'active',
  format: 'mixer',
  starts_at: '2026-12-01',
  ends_at: null,
  created_at: '2026-12-01',
  live_court_count: 1,
  mixer_plan: plan,
  mixer_lineup_revision: 2,
}

function makeMatch(id: string, seq: number, round: number, home: string[], away: string[], liveStatus: MatchWithTeams['live_status'] = 'available'): MatchWithTeams {
  return {
    id,
    season_id: season.id,
    home_team_id: 'side-a',
    away_team_id: 'side-b',
    round_number: round,
    mixer_sequence_number: seq,
    home_pool_player_ids: home,
    away_pool_player_ids: away,
    home_score: null,
    away_score: null,
    winner_team_id: null,
    winner: null,
    status: 'scheduled',
    live_status: liveStatus,
    live_court_number: null,
    result_recorded_at: null,
    created_at: '2026-12-01',
    home_team: { id: 'side-a', name: 'A', color: '#000', players: [] },
    away_team: { id: 'side-b', name: 'B', color: '#000', players: [] },
  }
}

const i18n = createInstance()
let root: Root
let client: QueryClient
let container: HTMLDivElement

async function flush() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

async function selectValue(select: HTMLSelectElement, value: string) {
  await act(async () => {
    select.value = value
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  mocks.confirm.mockReset()
  mocks.mixerBetCount.mockReset()
  mocks.replaceMixerPlayer.mockReset()
  mocks.pool = pool
  mocks.matches = [
    makeMatch('m1', 1, 1, ['p1', 'p2'], ['p3', 'p4']),
    makeMatch('m2', 2, 2, ['p1', 'p5'], ['p2', 'p6'], 'playing'),
  ]
  await i18n.init({
    lng: 'en',
    resources: { en: { translation: en }, vi: { translation: viLocale } },
    interpolation: { escapeValue: false },
  })
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  container.remove()
  vi.unstubAllGlobals()
})

describe('MixerMatchPlayerReplacement', () => {
  it('blocks a swap that recreates a reversed matchup before confirming', async () => {
    mocks.matches[1] = makeMatch('m2', 2, 2, ['p4', 'p3'], ['p5', 'p1'])
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <I18nextProvider i18n={i18n}>
            <MixerMatchPlayerReplacement match={mocks.matches[0]!} season={season} />
          </I18nextProvider>
        </QueryClientProvider>,
      )
    })

    const openBtn = container.querySelector('button')!
    await act(async () => { openBtn.click() })

    const [outgoing, incoming] = [...container.querySelectorAll('select')]
    expect([...incoming!.options].map(o => o.value)).toEqual(['', 'p5', 'p6'])

    await selectValue(outgoing!, 'p2')
    await selectValue(incoming!, 'p5')

    const submit = [...container.querySelectorAll('button')].find(b => b.textContent === en.matchReplacement.action)!
    await act(async () => { submit.click() })
    await flush()

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(en.mixer.duplicate)
    expect(mocks.confirm).not.toHaveBeenCalled()
    expect(mocks.replaceMixerPlayer).not.toHaveBeenCalled()
  })

  it('excludes busy players, shows counts, exceeded limits, and bet count before saving', async () => {
    mocks.matches = [
      makeMatch('m1', 1, 1, ['p1', 'p2'], ['p3', 'p4']),
      makeMatch('m2', 2, 2, ['p1', 'p5'], ['p3', 'p6']),
    ]
    mocks.mixerBetCount.mockResolvedValueOnce(2)
    mocks.confirm.mockResolvedValueOnce(true)
    mocks.replaceMixerPlayer.mockResolvedValueOnce(undefined)

    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <I18nextProvider i18n={i18n}>
            <MixerMatchPlayerReplacement match={mocks.matches[0]!} season={season} />
          </I18nextProvider>
        </QueryClientProvider>,
      )
    })

    const openBtn = container.querySelector('button')!
    await act(async () => { openBtn.click() })

    const [outgoing, incoming] = [...container.querySelectorAll('select')]
    expect([...incoming!.options].map(o => o.value)).toEqual(['', 'p5', 'p6'])

    await selectValue(outgoing!, 'p2')
    await selectValue(incoming!, 'p5')

    const submit = [...container.querySelectorAll('button')].find(b => b.textContent === en.matchReplacement.action)!
    await act(async () => { submit.click() })
    await flush()

    expect(mocks.mixerBetCount).toHaveBeenCalledWith('m1')
    expect(mocks.confirm).toHaveBeenCalledTimes(1)
    const [, options] = mocks.confirm.mock.calls[0]!
    const detailsContainer = document.createElement('div')
    const detailsRoot = createRoot(detailsContainer)
    await act(async () => detailsRoot.render(options.details))
    const text = detailsContainer.textContent ?? ''
    await act(async () => detailsRoot.unmount())

    expect(text).toContain('Bob · 0 games')
    expect(text).toContain('David · 2 games')
    expect(text).toContain(en.mixer.void.replace('{{count}}', '2'))
    expect(text).toContain(en.mixer.warning)
    expect(text).toContain(en.mixer.maxPartnerMeetings)
    expect(text).toContain(en.mixer.maxRatingDifference)

    expect(mocks.replaceMixerPlayer).toHaveBeenCalledWith(mocks.matches[0]!, 'p2', 'p5', 2, 2)
  })

  it('filters out players currently on court and does not save when confirmation is cancelled', async () => {
    mocks.mixerBetCount.mockResolvedValueOnce(1)
    mocks.confirm.mockResolvedValueOnce(false)

    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <I18nextProvider i18n={i18n}>
            <MixerMatchPlayerReplacement match={mocks.matches[0]!} season={season} />
          </I18nextProvider>
        </QueryClientProvider>,
      )
    })

    await act(async () => { container.querySelector('button')!.click() })
    const [, incoming] = [...container.querySelectorAll('select')]
    // p5 and p6 are playing in m2 so neither is available
    expect([...incoming!.options].map(o => o.value)).toEqual([''])
    expect(mocks.replaceMixerPlayer).not.toHaveBeenCalled()
  })

  it('shows a specific error when settled bets block lineup changes', async () => {
    mocks.matches = [
      makeMatch('m1', 1, 1, ['p1', 'p2'], ['p3', 'p4']),
      makeMatch('m2', 2, 2, ['p1', 'p5'], ['p3', 'p6']),
    ]
    mocks.mixerBetCount.mockResolvedValueOnce(0)
    mocks.confirm.mockResolvedValueOnce(true)
    mocks.replaceMixerPlayer.mockRejectedValueOnce(new Error('BET_LINEUP: Settled bet lineups cannot change'))

    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <I18nextProvider i18n={i18n}>
            <MixerMatchPlayerReplacement match={mocks.matches[0]!} season={season} />
          </I18nextProvider>
        </QueryClientProvider>,
      )
    })

    await act(async () => { container.querySelector('button')!.click() })
    const [outgoing, incoming] = [...container.querySelectorAll('select')]
    await selectValue(outgoing!, 'p2')
    await selectValue(incoming!, 'p6')
    const submit = [...container.querySelectorAll('button')].find(b => b.textContent === en.matchReplacement.action)!
    await act(async () => { submit.click() })
    await flush()

    expect(container.textContent).toContain(en.mixer.replaceSettledBet)
  })
})
