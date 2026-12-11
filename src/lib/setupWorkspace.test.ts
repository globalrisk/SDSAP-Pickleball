import { describe, expect, it } from 'vitest'
import { resolveSetupSection, visibleSetupSections } from './setupWorkspace'

describe('Manage setup navigation', () => {
  it('shows the Prizes section for Team Duel seasons only', () => {
    expect(visibleSetupSections(true, false).season).toContain('prizes')
    expect(visibleSetupSections(false, false).season).not.toContain('prizes')
    expect(resolveSetupSection('prizes')).toBe('prizes')
  })

  it('keeps read-only Team Duel prizes and league settings reachable for archived leagues', () => {
    expect(visibleSetupSections(true, true)).toEqual({ season: ['prizes'], league: ['settings'] })
    expect(visibleSetupSections(false, true)).toEqual({ season: [], league: ['settings'] })
  })

  it('preserves old links to members, the roster, and league settings', () => {
    expect(resolveSetupSection('players')).toBe('members')
    expect(resolveSetupSection('season')).toBe('roster')
    expect(resolveSetupSection('league')).toBe('settings')
  })
})
