import { expect, it } from 'vitest'
import { searchable } from '../lib/playerSearch'
import { scrollTarget } from '../hooks/useLeagueScroll'

it('finds Vietnamese names across accent, case and d variants', () => {
  expect(searchable(' ĐẶNG Đức Bảo ')).toBe('dang duc bao')
  expect(searchable('Nguyễn')).toBe('nguyen')
})
it('prioritizes anchors and fixture links before row restoration', () => {
  const prior = { row: 'abc', offset: 25, y: 450 }
  expect(scrollTarget('', '?scope=mine', prior)).toEqual(prior)
  expect(scrollTarget('', '?match=x', prior)).toEqual({ id: 'match-x' })
  expect(scrollTarget('#create-fixtures', '?match=x', prior)).toEqual({ id: 'create-fixtures' })
  expect(scrollTarget('', '?status=results')).toEqual({ y: 0 })
})
