import { expect, it } from 'vitest'
import { filterQuery, matchFilters } from './matchFilters'
import { personalId } from '../hooks/usePersonalPlayer'

it('resolves browsing identity independently of lookup', () => {
  expect(personalId('session', 'linked', 'saved')).toBe('session')
  expect(personalId(undefined, 'linked', 'saved')).toBe('linked')
  expect(personalId(undefined, null, 'saved')).toBe('saved')
  const url = new URLSearchParams('player=other&betMatch=x&betView=offers')
  expect(matchFilters(url, 'scope=mine', 'me')).toMatchObject({ scope: 'all', player: 'other' })
  expect(filterQuery(url, { status: 'results' }).get('betView')).toBe('offers')
  expect(matchFilters(new URLSearchParams(), 'status=results', 'me')).toMatchObject({
    scope: 'mine',
    status: 'results',
  })
})
