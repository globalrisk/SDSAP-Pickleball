import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchCompletedMatchesForRatings, fetchRatingRevision } from './ratingRepository'
import { replayRatings } from './ratingReplay'

// Populate pre-global migration fixtures through the RPC available at that point.
export async function saveLegacyDuelResult(
  db: SupabaseClient, leagueId: string,
  match: { id: string; home_team_id: string; away_team_id: string; home_pool_player_ids?: string[] | null; away_pool_player_ids?: string[] | null },
  home: number, away: number,
) {
  const { data, error } = await db.from('league_players').select('pool_player_id, initial_rating').eq('league_id', leagueId)
  if (error) throw error
  const recordedAt = (await db.from('matches').select('result_recorded_at').eq('id', match.id).single()).data?.result_recorded_at ?? new Date().toISOString()
  const winnerTeamId = home > away ? match.home_team_id : match.away_team_id
  const finishedMatches = await fetchCompletedMatchesForRatings(db, leagueId, {
    matchId: match.id, mode: 'completed', winnerTeamId, resultRecordedAt: recordedAt,
    homePoolPlayerIds: match.home_pool_player_ids ?? undefined, awayPoolPlayerIds: match.away_pool_player_ids ?? undefined,
  })
  const replay = replayRatings({ pool: data.map(p => ({ id: p.pool_player_id, initial_rating: p.initial_rating })), finishedMatches, recordedAt })
  const result = await db.rpc('save_match_and_ratings_atomic', {
    p_league_id: leagueId, p_match_id: match.id, p_status: 'completed', p_winner_team_id: winnerTeamId,
    p_home_score: home, p_away_score: away, p_home_pool_player_ids: match.home_pool_player_ids,
    p_away_pool_player_ids: match.away_pool_player_ids, p_result_recorded_at: recordedAt,
    p_expected_revision: await fetchRatingRevision(db, leagueId), p_history_rows: replay.historyRows, p_player_ratings: replay.playerRatings,
  })
  if (result.error) throw result.error
}
