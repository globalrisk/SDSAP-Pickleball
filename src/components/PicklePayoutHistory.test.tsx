// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, expect, it, vi } from 'vitest'
import { ConfirmationContext } from '../lib/confirmation'
import en from '../i18n/locales/en.json'
import { PicklePayoutHistory } from './PicklePayoutHistory'
import type { PicklePayoutHistoryPage } from '../lib/picklePointsApi'

const api = vi.hoisted(() => ({ history: vi.fn(), undo: vi.fn() }))
vi.mock('../context/LeagueContext', () => ({ useLeague: () => ({ league: { id: 'league', name: 'SDSAP' } }) }))
vi.mock('../lib/picklePointsApi', () => ({
  fetchPicklePayoutHistory: api.history,
  undoPicklePayout: api.undo,
}))

beforeEach(() => {
  api.history.mockReset()
  api.undo.mockReset()
  sessionStorage.clear()
})

it('shows summary, filters, undone details, and retries a confirmed undo request idempotently', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })
  const page: PicklePayoutHistoryPage = {
    summary: { netPaidOut: '3000', activeCount: 1, undoneCount: 1 },
    items: [
      {
        id: 'payout-1',
        playerId: 'p1',
        playerName: 'Trọng',
        playerStatus: 'active',
        amount: '3000',
        balanceBefore: '5000',
        balanceAfter: '2000',
        reason: 'Cash payout',
        adminId: 'admin',
        adminName: 'club.admin',
        createdAt: '2026-12-20T10:00:00Z',
        reversal: null,
      },
      {
        id: 'payout-2',
        playerId: 'p2',
        playerName: 'Minh',
        playerStatus: 'active',
        amount: '1500',
        balanceBefore: '1500',
        balanceAfter: '0',
        reason: 'Typo',
        adminId: 'admin',
        adminName: 'club.admin',
        createdAt: '2026-12-19T10:00:00Z',
        reversal: {
          id: 'rev-2',
          reason: 'Entered wrong player',
          adminId: 'admin',
          adminName: 'club.admin',
          balanceAfter: '1500',
          createdAt: '2026-12-19T10:05:00Z',
        },
      },
    ],
    hasMore: false,
    nextCursor: null,
  }
  api.history.mockResolvedValue(page)
  api.undo
    .mockRejectedValueOnce(new Error('Network dropped'))
    .mockResolvedValueOnce({
      id: 'rev-1',
      payoutId: 'payout-1',
      playerId: 'p1',
      amount: '3000',
      balanceAfter: '5000',
      reason: 'Wrong amount',
      createdAt: '2026-12-20T10:05:00Z',
    })

  const confirm = vi.fn().mockResolvedValue(true)
  const i18n = createInstance()
  await i18n.init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } })
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const render = () => root.render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <ConfirmationContext.Provider value={confirm}>
          <PicklePayoutHistory
            mode="league"
            adminId="admin"
            players={[
              { id: 'p1', name: 'Trọng', status: 'active' },
              { id: 'p2', name: 'Minh', status: 'active' },
            ]}
          />
        </ConfirmationContext.Provider>
      </I18nextProvider>
    </QueryClientProvider>,
  )

  try {
    await act(async () => render())
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)) })
    expect(container.textContent).toContain('3.000 🥒')
    expect(container.textContent).toContain('Cash payout')
    expect(container.textContent).toContain('Entered wrong player')

    const undoOpenBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === en.picklePayout.undoAction)!
    await act(async () => undoOpenBtn.click())

    const reasonInput = container.querySelector<HTMLInputElement>('input')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(reasonInput, 'Wrong amount')
      reasonInput.dispatchEvent(new Event('input', { bubbles: true }))
    })

    const submit = () => container.querySelector<HTMLButtonElement>('button[type="submit"]')!
    await act(async () => submit().click())
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('3.000 🥒'), expect.anything())
    expect(api.undo).toHaveBeenCalledWith('league', 'payout-1', 'Wrong amount', expect.any(String))
    expect(submit().textContent).toBe(en.picklePayout.undoRetry)

    // Reopen component and retry the exact same idempotent request without re-confirming.
    await act(async () => root.render(null))
    await act(async () => render())
    expect(submit().textContent).toBe(en.picklePayout.undoRetry)
    await act(async () => submit().click())
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(api.undo.mock.calls[1]).toEqual(api.undo.mock.calls[0])
    expect(container.textContent).toContain('Payout undone · +3.000 🥒 refunded to Trọng')
    expect(sessionStorage.length).toBe(0)
  } finally {
    await act(async () => root.unmount())
    client.clear()
    container.remove()
    sessionStorage.clear()
    vi.unstubAllGlobals()
  }
})
