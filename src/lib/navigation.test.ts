import { describe, expect, it } from 'vitest'
import { visiblePrimaryNavItems } from './navigation'

describe('visiblePrimaryNavItems', () => {
  it('excludes Match Planner and Team Duel and keeps Standings in standard mode', () => {
    const paths = visiblePrimaryNavItems(false).map((item) => item.to)
    expect(paths).toEqual(['/', '/live', '/standings', '/matches', '/rankings', '/bets'])
  })

  it('hides Standings when team duel mode is selected', () => {
    const paths = visiblePrimaryNavItems(true).map((item) => item.to)
    expect(paths).toEqual(['/', '/live', '/matches', '/rankings', '/bets'])
  })
})
