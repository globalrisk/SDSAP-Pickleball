import { describe, expect, it } from 'vitest'
import { leagueLogoAccept, validateLeagueLogo } from './leagueLogo'

describe('league logo validation', () => {
  it.each(leagueLogoAccept.split(','))('accepts a %s logo at the storage size limit', type => {
    expect(validateLeagueLogo({ type, size: 2 * 1024 * 1024 })).toBeNull()
  })

  it('rejects unsupported formats and files over the storage size limit', () => {
    expect(validateLeagueLogo({ type: 'image/gif', size: 100 })).toBe('type')
    expect(validateLeagueLogo({ type: 'image/png', size: 2 * 1024 * 1024 + 1 })).toBe('size')
  })
})
