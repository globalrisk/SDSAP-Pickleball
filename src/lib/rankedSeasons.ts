import { supabase } from './supabase'
import { fetchAllPages } from './pagination'
import { CONVERGENCE_SCORING, hasRank, rankedPeriods, usesRanked, type RankedSeason } from './ranked'
import type { PlayerRankingRow } from '../types'

const key = (id:string) => 'sdsap-ranked-preview-v1:' + id
// Dev builds point at a shared Supabase project. Never publish test seasons there.
export const preview = import.meta.env.DEV && !import.meta.env.TEST && import.meta.env.VITE_RANKED_SHARED !== 'true'

export async function readSeasons(id:string): Promise<RankedSeason[]> {
  if (!usesRanked(id)) return []
  if (preview) return JSON.parse(localStorage.getItem(key(id)) ?? '[]')
  const {data, error} = await fetchAllPages((from,to) => supabase.from('ranked_seasons')
    .select('number, started_at, ended_at, openings, final_rows, scoring_version')
    .eq('league_id',id).order('number').range(from,to))
  if (error) throw error
  return data as RankedSeason[]
}

export function archivedRows(seasons: RankedSeason[]) {
  const latest = seasons.at(-1)
  const periods = rankedPeriods(seasons)
  return (latest?.final_rows ?? []).map(row => {
    const ranked = row.ranked!
    const openings = {...ranked.openings}
    const points = {...ranked.points}
    for (const season of seasons.slice(0,-1)) {
      const past = season.final_rows?.find(r=>r.id===row.id)?.ranked
      if (!past || !hasRank(past)) continue
      Object.assign(openings,past.openings)
      Object.assign(points,past?.points)
    }
    return {...row,ranked:{...ranked,periods,openings,points}}
  })
}

export function snapshot(rows:PlayerRankingRow[]) {
  return rows.map(row=>{
    const s=row.ranked!
    const points=row.provisional ? {} : Object.fromEntries(Object.entries(s.points).filter(([,p])=>p.q===s.q))
    const next = {...row, ratingDeviation:0, conservativeRating:0, volatility:0,
      ranked:{...s, periods:undefined, openings:row.provisional ? {} : {[s.q]:s.openings[s.q]!}, points}}
    delete next.avatarUrl
    return next
  })
}

export interface Decision {
  number:number
  revision:number
  openings:Record<string,number>
  final:PlayerRankingRow[] | null
}

export async function confirmSeason(id:string, decision:Decision) {
  if (!usesRanked(id)) throw new Error('Ranked seasons are unavailable for this league.')
  const {number,revision,openings,final}=decision
  if (preview) {
    const seasons = await readSeasons(id)
    const last = seasons.at(-1)
    const now = new Date().toISOString()
    if (final && last?.number === number && !last.ended_at) {
      last.ended_at=now
      last.final_rows=final
    } else if (!final && (!last || last.ended_at) && number===(last?.number ?? 0)+1) {
      seasons.push({number,started_at:now,ended_at:null,openings,final_rows:null,scoring_version:CONVERGENCE_SCORING})
    } else throw new Error('Season changed. Refresh the page.')
    localStorage.setItem(key(id),JSON.stringify(seasons))
    return
  }
  const {error}=await supabase.rpc('manage_ranked_season',{
    p_league:id,p_number:number,p_revision:revision,p_final:final
  })
  if (error) throw new Error(error.message)
}
