import { describe, expect, it } from 'vitest'
import { reconcileLeagueTeamDrafts, type TeamDraft } from './leagueTeamDraft'
import { findPlayersWithName, playerIdentityLabels } from './playerIdentity'
import { summarizeSeasonResults } from './seasonResults'

const makeTeam = (index: number): TeamDraft => ({
  key: `new-${index}`,
  name: `Team ${index + 1}`,
  color: '#123456',
  poolPlayerIds: ['', ''],
})

describe('league team drafts', () => {
  const roster = ['a', 'b', 'c', 'd']
  const teams: TeamDraft[] = [
    { key: '1', name: 'Falcons', color: '#222222', poolPlayerIds: ['c', 'a'] },
    { key: '2', name: 'Owls', color: '#333333', poolPlayerIds: ['b', 'd'] },
  ]

  it('preserves edits when the same roster returns from the previous step', () => {
    expect(reconcileLeagueTeamDrafts(teams, roster, ['d', 'c', 'b', 'a'], makeTeam)).toBe(teams)
  })

  it('only replaces the departed player and keeps names, colors and complete pairs', () => {
    expect(reconcileLeagueTeamDrafts(teams, roster, ['a', 'b', 'd', 'e'], makeTeam)).toEqual([
      { ...teams[0], poolPlayerIds: ['e', 'a'] },
      teams[1],
    ])
  })

  it('fills the new team when a pair of players is added', () => {
    const updated = reconcileLeagueTeamDrafts(teams, roster, [...roster, 'e', 'f'], makeTeam)
    expect(updated.slice(0, 2)).toEqual(teams)
    expect(updated[2]?.poolPlayerIds).toEqual(['e', 'f'])
  })
})

it('finds matching names across case and whitespace and gives each identity a different label', () => {
  const players = [
    { id: 'abcdef12345', name: 'Alex Lee', leagueNames: ['SDSAP'] },
    { id: 'abcdef12346', name: 'alex lee', leagueNames: ['SDSAP'] },
    { id: 'other', name: 'Linh Tran' },
  ]

  const labels = playerIdentityLabels(players)
  expect(findPlayersWithName(players, '  ALEX  LEE ')).toEqual(players.slice(0, 2))
  expect(labels.get(players[0]!.id)).toContain('#abcdef12345')
  expect(labels.get(players[1]!.id)).toContain('#abcdef12346')
  expect(labels.get(players[2]!.id)).toBe('Linh Tran')
})

it('includes forfeits as results and reports cancellations outside the results denominator', () => {
  expect(summarizeSeasonResults([
    { status: 'completed' },
    { status: 'forfeit' },
    { status: 'scheduled' },
    { status: 'cancelled' },
  ])).toEqual({ completed: 2, total: 3, cancelled: 1 })
})
