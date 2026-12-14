import { ratingActivityDate } from './ratingInactivity'
import { supabase } from './supabase'
import { fetchAllPages } from './pagination'
import { fetchCompletedMatchesForRatings } from './ratingRepository'
import { toDoublesMatchPlayers } from './ratingReplay'
import { CONVERGENCE_SCORING, hasRank, periodAt, type Game, type Ranked, type RankedSeason } from './ranked'
import type { RatingHistoryPoint } from '../types'

export async function rankedGames(leagueId: string, active: RankedSeason): Promise<Game[]> {
  const [results, pending] = await Promise.all([
    fetchCompletedMatchesForRatings(supabase, leagueId),
    fetchAllPages((from,to) => supabase.from('matches').select('season_id,seasons!inner(league_id)')
      .eq('seasons.league_id',leagueId).eq('status','scheduled').order('id').range(from,to))
  ])
  if (pending.error) throw pending.error
  const open = new Set(pending.data.map(m => m.season_id))
  // The first rated result determines tournament membership.
  const quarters = new Map<string,number>()
  return results.flatMap(m => {
    const pair = toDoublesMatchPlayers(m)
    if (!pair) return []
    const date = ratingActivityDate(m)
    if (!date) return []
    const q = quarters.get(m.season_id) ?? (periodAt([active],date)?.number ?? 0)
    quarters.set(m.season_id,q)
    return q === active.number ? [{id:m.id, event:m.season_id, quarter:q,
      finished:!open.has(m.season_id), winners:pair.winnerPoolIds, resultRecordedAt:m.result_recorded_at}] : []
  })
}

export function rankedHistory(ranked: Ranked, raw: RatingHistoryPoint[]) {
  const placed = hasRank(ranked)
  const convergenceSeasons = new Set(ranked.periods
    ?.filter(period => period.scoring_version === CONVERGENCE_SCORING)
    .map(period => period.number))
  const displayRp = (rp: number, season: number) => convergenceSeasons.has(season) ? Math.round(rp) : rp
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
