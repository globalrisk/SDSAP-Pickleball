import { expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { SquadLineups } from './SquadLineups'

vi.mock('../context/LeagueContext', () => ({
  useLeague: () => ({ league: { id: 'test' }, leaguePath: (path: string) => path }),
}))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
vi.mock('../hooks/useTeams', () => ({
  useTeamsWithPlayers: () => ({
    data: ['b', 'a'].map(id => ({
      id, name: 'Team ' + id,
      players: [1, 2, 3, 4].map(n => ({ id: id + n, pool_player_id: id + n, name: 'Player ' + id + n })),
    })),
  }),
}))
vi.mock('../hooks/useMatchPlayerMeta', () => ({
  useMatchPlayerMeta: () => ({
    honors: { byPlayerId: {} },
    rankingsById: new Map([1, 2, 3, 4].map(n => ['a' + n, { rating: 1500 + n * 10, rank: null }])),
    isRankedLeagueBoard: false,
  }),
}))

it('keeps scoreboard order, links the full squad and leaves incomplete averages blank', () => {
  const html = renderToStaticMarkup(<MemoryRouter><SquadLineups ids={['a', 'b']} /></MemoryRouter>)
  expect(html).toContain('<details class=')
  expect(html.indexOf('Team a')).toBeLessThan(html.indexOf('Team b'))
  expect(html.match(/href="\/players\//g)).toHaveLength(8)
  expect(html).toContain('href="/players/a4"')
  expect(html).toContain('lineups.average<span>1525</span>')
  expect(html).toContain('lineups.average<span>—</span>')
})
