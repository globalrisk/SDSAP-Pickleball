import type { TFunction } from 'i18next'
import type { DuelGamesPerFixture, Match } from '../types'

type FixtureGame = Pick<Match, 'id' | 'duel_sequence_number' | 'duel_game_in_fixture' | 'status'>

export function isSecondDuelGame(match: Pick<Match, 'duel_game_in_fixture'>): boolean {
  return match.duel_game_in_fixture === 2
}

export function blockedDuelGameIds(matches: readonly FixtureGame[], gamesPerFixture?: DuelGamesPerFixture): Set<string> {
  const blocked = new Set<string>()
  if (gamesPerFixture !== 2) return blocked

  const resolved = new Set(matches.filter(match => match.status === 'completed' || match.status === 'forfeit')
    .map(match => match.duel_sequence_number))
  for (const match of matches) {
    const sequence = match.duel_sequence_number
    if (sequence != null && isSecondDuelGame(match) && !resolved.has(sequence - 1)) blocked.add(match.id)
  }
  return blocked
}

export function duelFixtureGameLabel(
  t: TFunction,
  match: Pick<Match, 'duel_sequence_number' | 'duel_game_in_fixture' | 'round_number'>,
  gamesPerFixture?: DuelGamesPerFixture,
): string | null {
  const sequence = match.duel_sequence_number
  if (sequence == null) return null
  if (gamesPerFixture === 2) {
    return t('leagueDuel.fixtureGameLabel', {
      fixture: Math.ceil(sequence / 2), game: isSecondDuelGame(match) ? 2 : 1, round: match.round_number,
    })
  }
  return t('leagueDuel.gameLabel', { game: sequence, round: match.round_number })
}
