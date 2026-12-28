// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import en from '../i18n/locales/en.json'
import viLocale from '../i18n/locales/vi.json'
import { MIXER_PLAN_VERSION, mixerMetrics, type MixerPlan } from '../lib/mixer'
import type { PoolPlayer, Season } from '../types'

const mocks = vi.hoisted(() => ({
  generateMixer: vi.fn(),
  saveMixer: vi.fn(),
}))

vi.mock('../lib/mixerApi', () => ({
  generateMixer: mocks.generateMixer,
  saveMixer: mocks.saveMixer,
}))

import { MixerSetup } from './MixerSetup'

const pool: PoolPlayer[] = Array.from({ length: 11 }, (_, index) => ({
  id: `p${index + 1}`,
  name: `Player ${index + 1}`,
  status: 'active',
  rating: 1500,
  rating_deviation: 90,
  volatility: 0.06,
  initial_rating: 1500,
  created_at: '2026-12-01T00:00:00Z',
}))

const rosterIds = pool.map(p => p.id)

const season: Season = {
  id: 'season-1',
  league_id: 'league-1',
  name: 'Free Style 11',
  status: 'active',
  format: 'mixer',
  starts_at: '2026-12-01T00:00:00Z',
  ends_at: null,
  created_at: '2026-12-01T00:00:00Z',
  live_court_count: 2,
  mixer_plan: null,
  mixer_plan_hash: null,
}

const i18n = createInstance()
let root: Root
let client: QueryClient
let container: HTMLDivElement
const refresh = vi.fn(async () => {})

async function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => {
    setter.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function flush() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  mocks.generateMixer.mockReset()
  mocks.saveMixer.mockReset()
  refresh.mockClear()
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

async function renderSetup(props: Partial<Parameters<typeof MixerSetup>[0]> = {}, lang = 'en') {
  await act(async () => {
    await i18n.changeLanguage(lang)
    root.render(
      <QueryClientProvider client={client}>
        <I18nextProvider i18n={i18n}>
          <MixerSetup
            season={season}
            rosterIds={rosterIds}
            pool={pool}
            editable
            refresh={refresh}
            {...props}
          />
        </I18nextProvider>
      </QueryClientProvider>,
    )
  })
}

describe('MixerSetup', () => {
  it('previews equal-time recommendations and custom match distribution for 11 players', async () => {
    await renderSetup()
    expect(container.textContent).toContain('11 players × 4 games')
    const buttons = [...container.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')]
    expect(buttons.map(b => b.textContent)).toEqual(['11', '22', '33'])
    expect(buttons[0]?.getAttribute('aria-pressed')).toBe('true')
    expect(buttons[0]?.className).toContain('bg-ds-accent')
    expect(buttons[0]?.className).toContain('text-ds-accent-ink')
    expect(buttons[0]?.className).not.toContain('bg-[#263750]')
    expect(buttons[1]?.getAttribute('aria-pressed')).toBe('false')
    expect(buttons[1]?.className).toContain('bg-ds-secondary')
    expect(buttons[1]?.className).toContain('text-ds-text')

    const matchInput = container.querySelector<HTMLInputElement>('input[type="number"]')!
    await setInputValue(matchInput, '15')
    expect(container.textContent).toContain('6 players × 5 games · 5 players × 6 games')
  })

  it('shows estimated progress only while the solver is running on timeout', async () => {
    let finish!: () => void
    mocks.generateMixer.mockImplementationOnce(() => new Promise(resolve => {
      finish = () => resolve({ status: 'UNKNOWN' })
    }))
    await renderSetup()
    const submit = [...container.querySelectorAll('button')].find(b => b.textContent === en.mixer.generate)!
    await act(async () => submit.click())
    await flush()
    const bar = container.querySelector('[role="progressbar"]')
    expect(bar?.getAttribute('aria-valuetext')).toContain('%')
    expect(Number(bar?.getAttribute('aria-valuenow'))).toBeLessThan(100)
    await act(async () => finish())
    await flush()
    expect(container.querySelector('[role="progressbar"]')).toBeNull()
  })

  it('requires explicit confirmation on infeasible suggestions and handles timeout status', async () => {
    mocks.generateMixer.mockResolvedValueOnce({
      status: 'INFEASIBLE',
      suggestions: { maxOpponentMeetings: 2, maxMatchProbability: 0.65 },
    })
    await renderSetup()

    const submit = [...container.querySelectorAll('button')].find(b => b.textContent === en.mixer.generate)!
    await act(async () => { submit.click() })
    await flush()

    expect(container.textContent).toContain(en.mixer.INFEASIBLE)
    const applyButton = [...container.querySelectorAll('button')].find(b => b.textContent?.includes(en.mixer.apply))!
    const cap = container.querySelector<HTMLInputElement>('#mixer-limit-maxMatchProbability')!
    expect(cap.value).toBe('60')
    expect(applyButton.textContent).toContain('65.0%')
    expect(applyButton.textContent).toContain('2')
    await act(async () => { applyButton.click() })
    expect(cap.value).toBe('65')
    expect(container.querySelector<HTMLInputElement>('#mixer-limit-maxOpponentMeetings')!.value).toBe('2')
    expect(container.textContent).not.toContain(en.mixer.INFEASIBLE)

    mocks.generateMixer.mockResolvedValueOnce({ status: 'UNKNOWN' })
    const generateAgain = [...container.querySelectorAll('button')].find(b => b.textContent === en.mixer.generate)!
    await act(async () => { generateAgain.click() })
    await flush()
    expect(container.textContent).toContain(en.mixer.UNKNOWN)
  })

  it('shows preview metrics, explains stale save failures, and renders saved original schedule', async () => {
    const smallPool = pool.slice(0, 5)
    const smallIds = smallPool.map(p => p.id)
    const plan: MixerPlan = {
      version: MIXER_PLAN_VERSION,
      rosterIds: smallIds,
      settings: {
        courtCount: 1,
        matchCount: 2,
        maxPartnerMeetings: 1,
        maxOpponentMeetings: 2,
        maxMatchProbability: null,
        maxRatingDifference: null,
      },
      games: [
        { id: 1, round: 1, homePoolPlayerIds: ['p1', 'p2'], awayPoolPlayerIds: ['p3', 'p4'] },
        { id: 2, round: 2, homePoolPlayerIds: ['p1', 'p3'], awayPoolPlayerIds: ['p2', 'p5'] },
      ],
    }
    const metrics = mixerMetrics(plan, smallPool)
    mocks.generateMixer.mockResolvedValueOnce({
      status: 'FEASIBLE',
      plan,
      metrics,
      revision: 3,
      fingerprint: 'fp',
      hash: null,
    })
    mocks.saveMixer.mockRejectedValueOnce(new Error('MIXER_STALE: Ratings changed'))

    await renderSetup({ rosterIds: smallIds, pool: smallPool })
    const matchInput = container.querySelector<HTMLInputElement>('input[type="number"]')!
    await setInputValue(matchInput, '2')
    const submit = [...container.querySelectorAll('button')].find(b => b.textContent === en.mixer.generate)!
    await act(async () => { submit.click() })
    await flush()

    expect(container.textContent).toContain(en.mixer.preview)
    expect([...container.querySelectorAll('dl dt')].map(label => label.textContent)).toEqual([
      en.mixer.uniquePartners, en.mixer.uniqueOpponents, en.mixer.longestRun, en.mixer.longestRest, en.mixer.doubleRests,
      en.mixer.avgTeammates, en.mixer.avgOpponents, en.mixer.average, en.mixer.worst,
      en.mixer.totalGames, en.mixer.rounds, en.mixer.utilization, en.mixer.unused,
    ])
    expect(container.textContent).toContain('100.0%')
    expect(container.textContent).toContain(en.mixer.partnerHelp)
    expect(container.textContent).toContain(en.mixer.opponentHelp)
    expect(container.textContent).toContain('Teammates: 2 · Opponents: 4')
    expect(container.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('100')
    expect(container.textContent).toContain(en.mixer.FEASIBLE)

    const saveButton = [...container.querySelectorAll('button')].find(b => b.textContent === en.mixer.save)!
    await act(async () => { saveButton.click() })
    await flush()

    expect(container.textContent).toContain(en.mixer.staleRatings)
    expect(refresh).toHaveBeenCalled()

    await renderSetup({
      season: { ...season, mixer_plan: plan },
      rosterIds: smallIds,
      pool: smallPool,
      editable: false,
    }, 'vi')
    expect(container.textContent).toContain(viLocale.mixer.original)
    expect(container.textContent).toContain('Player 1 + Player 2')
  })
})
