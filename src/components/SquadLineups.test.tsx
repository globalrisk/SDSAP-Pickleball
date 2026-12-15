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
    rankingsById: new Map([1, 2, 3, 4].map(n => ['a' + n, { avatarUrl: '/avatar-' + n + '.jpg', ranked: { rp: 1500 + n * 10 }, rank: n }])),
    isRankedLeagueBoard: true,
  }),
}))

it('keeps scoreboard order, links the full squad and shows crests without RP, including provisional squads', () => {
  const html = renderToStaticMarkup(<MemoryRouter><SquadLineups ids={['a', 'b']} /></MemoryRouter>)
  expect(html).toContain('<details class=')
  expect(html.indexOf('Team a')).toBeLessThan(html.indexOf('Team b'))
  expect(html.match(/href="\/players\//g)).toHaveLength(8)
  expect(html).toContain('href="/players/a4"')
  expect(html).not.toMatch(/1510|1520|1525|1530|1540/)
  const summary = html.slice(html.indexOf('<summary'), html.indexOf('</summary>'))
  expect(summary.match(/<img /g)).toHaveLength(3)
  expect(summary).not.toContain('avatar-4.jpg')
  expect(summary).not.toContain('role="img"')
  expect(html.match(/role="img"/g)).toHaveLength(10)
  expect(html).toContain('lineups.rank<span role="img" aria-label="Platinum IV"')
  expect(html).toContain('lineups.rank<span role="img" aria-label="lineups.unranked"')
})
