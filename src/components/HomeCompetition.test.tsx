// @vitest-environment jsdom
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { HomeCompetition } from './HomeCompetition'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }))
vi.mock('../context/LeagueContext', () => ({ useLeague: () => ({ league: { id: 'league' }, leaguePath: (path: string) => path }) }))
vi.mock('../context/SeasonContext', () => ({ useSeason: () => ({ selectedSeason: { id: 's', format: 'team_duel' } }) }))
vi.mock('../hooks/usePlayerPreference', () => ({ usePlayerPreference: () => ({ playerId: 'a' }) }))
vi.mock('../hooks/usePlayerPool', () => ({ usePlayerPool: () => ({ data: [] }) }))
vi.mock('../hooks/useStandings', () => ({ useStandings: () => ({
  mixerStandings: [],
  standings: [{ team: { id: 'team', name: 'Team A' }, players: [{ poolPlayerId: 'a' }, { poolPlayerId: 'b' }], played: 1, wins: 1, losses: 0, points: 3 }],
}) }))
vi.mock('../hooks/usePlayerRankings', () => ({ usePlayerRankings: () => ({ data: [
  { id: 'a', name: 'First player', status: 'active', rating: 1500, rank: 1 },
  { id: 'b', name: 'Second player', status: 'active', rating: 1490, rank: 2 },
] }) }))
vi.mock('../hooks/useRankingHonors', () => ({ useRankingHonors: () => ({
  byPlayerId: { a: { podium: { kind: 'top1', stage: 2 }, streak: { count: 6, stage: 3 } } },
  executioner: { playerId: 'b', stage: 4 },
}) }))

it('layers team honors in standings and puts them on their owners in ranked rows', () => {
  const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  const host = document.createElement('div')
  const root = createRoot(host)
  try {
    flushSync(() => root.render(<MemoryRouter><HomeCompetition /></MemoryRouter>))
    expect(host.querySelectorAll('[data-honor-portrait]')).toHaveLength(2)
    expect(host.querySelector('[data-on-fire-stage="3"]')).toBeTruthy()
    flushSync(() => host.querySelectorAll('button')[1].click())
    const [first, second] = host.querySelectorAll('tbody tr')
    expect(first.querySelector('[data-honor-portrait="top1"]')).toBeTruthy()
    expect(first.querySelector('[data-on-fire-stage="3"]')).toBeTruthy()
    expect(first.textContent).not.toContain('🔥')
    expect(second.querySelector('[data-honor-portrait="executioner"]')).toBeTruthy()
    expect(second.querySelector('[data-on-fire-stage]')).toBeNull()
  } finally {
    root.unmount()
    canvas.mockRestore()
  }
})
