// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider, QueryObserver } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { ConfirmationContext } from '../lib/confirmation'
import type { MatchWithTeams, Season } from '../types'
import { SeasonMatchDeletion } from './SeasonMatchDeletion'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('../lib/seasonMatchDeletionApi', () => ({
  fetchSeasonMatchDeletionPreview: async () => ({ canDelete: true }),
  deleteSeasonMatchesAndBets: async () => ({ matchCount: 1 }),
}))

it('refreshes player assignments after deleting Free Style fixtures', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const client = new QueryClient()
  const season = { id: 'season', status: 'active', format: 'mixer' } as Season
  const fixtures = [{ status: 'scheduled' }] as MatchWithTeams[]
  const queryKey = ['assigned-pool-players', season.id]
  client.setQueryData(queryKey, ['player'])
  const observer = new QueryObserver(client, { queryKey, staleTime: Infinity, queryFn: async () => [] })
  const unsubscribe = observer.subscribe(() => {})
  const container = document.createElement('div')
  const root = createRoot(container)
  try {
    await act(async () => root.render(
      <QueryClientProvider client={client}>
        <ConfirmationContext.Provider value={async () => true}>
          <SeasonMatchDeletion season={season} fixtures={fixtures} />
        </ConfirmationContext.Provider>
      </QueryClientProvider>,
    ))
    await act(async () => container.querySelector('button')!.click())
    expect(client.getQueryData(queryKey)).toEqual([])
  } finally {
    act(() => root.unmount())
    unsubscribe()
    client.clear()
    vi.unstubAllGlobals()
  }
})
