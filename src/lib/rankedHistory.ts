import { supabase } from './supabase'
import { fetchAllPages } from './pagination'
import { fetchCompletedMatchesForRatings } from './ratingRepository'
import { BALANCED_SCORING, hasRank, rankedSeasonMatches, usesRoundedRp, type Game, type Ranked, type RankedSeason } from './ranked'
import type { RatingHistoryPoint } from '../types'

export async function rankedGames(leagueId: string, active: RankedSeason): Promise<Game[]> {
  const [results, pending, probabilities] = await Promise.all([
    fetchCompletedMatchesForRatings(supabase, leagueId),
    fetchAllPages((from,to) => supabase.from('matches').select('season_id,seasons!inner(league_id)')
      .eq('seasons.league_id',leagueId).eq('status','scheduled').order('id').range(from,to)),
    active.scoring_version === BALANCED_SCORING
      ? fetchAllPages((from, to) => supabase
          .rpc('ranked_match_win_probabilities', { p_league_id: leagueId })
          .order('match_id')
          .range(from, to))
      : Promise.resolve({ data: [] as { match_id: string; winner_win_probability: number }[], error: null }),
  ])
  if (pending.error) throw pending.error
  if (probabilities.error) throw probabilities.error
  const open = new Set(pending.data.map(m => m.season_id))
  const winProbByMatch = new Map(
    ((probabilities.data ?? []) as { match_id: string; winner_win_probability: number }[]).map((row) => [
      row.match_id,
      row.winner_win_probability,
    ]),
  )
  return rankedSeasonMatches(results, active).map(({ match, players }) => ({
    id: match.id,
    event: match.season_id,
    quarter: active.number,
    finished: !open.has(match.season_id),
    winners: players.winnerPoolIds,
    losers: players.loserPoolIds,
    resultRecordedAt: match.result_recorded_at,
    winProbability: winProbByMatch.get(match.id) ?? null,
  }))
}

export function rankedHistory(ranked: Ranked, raw: RatingHistoryPoint[]) {
  const placed = hasRank(ranked)
  const roundedSeasons = new Set(ranked.periods
    ?.filter(period => usesRoundedRp(period.scoring_version))
    .map(period => period.number))
  const displayRp = (rp: number, season: number) => roundedSeasons.has(season) ? Math.round(rp) : rp
  const games = raw.filter(p => p.matchId).map(p => {
    const point = ranked.points[p.matchId!]
    if (point?.q === ranked.q && !placed) return {...p, rating:0, rankedQuarter:undefined, legacy:true, ratingDeviation:0}
    return {...p, rating: point ? displayRp(point.rp, point.q) : 0, rankedQuarter: point?.q, legacy: !point, ratingDeviation: 0}
  })
  const history: RatingHistoryPoint[] = games.filter(p => p.legacy)
  for (const [key, rating] of Object.entries(ranked.openings)) {
    const q = Number(key)
    if (q === ranked.q && !placed) continue
    const points = games.filter(p => p.rankedQuarter === q)
    history.push({ id: 'opening-' + q, matchId: null, rating: displayRp(rating, q), rankedQuarter: q, ratingDeviation: 0,
      recordedAt: ranked.periods?.find(p=>p.number===q)?.started_at ?? '', sequence: (points[0]?.sequence ?? ((history.at(-1)?.sequence ?? 0)+1)) - 0.5,
      roundNumber:null, seasonId:null, seasonName:null, seasonStartsAt:null, resultRecordedAt:null,
      result:null, partnerName:null, opponentNames:[], scoreLabel:null }, ...points)
  }
  return history
}
