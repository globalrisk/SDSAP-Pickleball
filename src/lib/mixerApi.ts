import { supabase } from './supabase'
import { fetchFlexibleDuelContext } from './leagueTeamDuelApi'
import { MIXER_PLAN_VERSION, validateMixerPlan, type MixerGame, type MixerPlan, type MixerSettings } from './mixer'
import type { Match, Season } from '../types'

export async function generateMixer(season: Season, ids: string[], settings: MixerSettings) {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session) throw new Error('SOLVER_UNAUTHORIZED')
  const { rosterIds, pool, revision, fingerprint } = await fetchFlexibleDuelContext(season.league_id, season.id)
  if (ids.length !== rosterIds.length || ids.some(id => !rosterIds.includes(id))) throw new Error('MIXER_STALE_DRAFT')
  const response = await fetch('/api/mixer-solve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + data.session.access_token },
    body: JSON.stringify({ leagueId: season.league_id, seasonId: season.id, revision, fingerprint, rosterIds, settings }),
  })
  const result: {
    status: 'OPTIMAL' | 'FEASIBLE' | 'UNKNOWN' | 'INFEASIBLE'
    games: MixerGame[]
    suggestions?: Partial<MixerSettings>
    error?: string
  } = await response.json()
  if (!response.ok) throw new Error(result.error ?? 'SOLVER_ERROR')
  if (result.status === 'INFEASIBLE' || result.status === 'UNKNOWN') {
    return { status: result.status, suggestions: result.suggestions }
  }
  if (!['OPTIMAL', 'FEASIBLE'].includes(result.status)) throw new Error('MIXER_INVALID')
  const games: MixerGame[] = result.games.map((game, index) => ({ ...game, id: game.id ?? index + 1 }))
  const plan: MixerPlan = { version: MIXER_PLAN_VERSION, rosterIds, settings, games }
  const metrics = validateMixerPlan(plan, pool)
  return { status: result.status, plan, metrics, revision, fingerprint, hash: season.mixer_plan_hash ?? null }
}

export type MixerPreview = Extract<Awaited<ReturnType<typeof generateMixer>>, { plan: MixerPlan }>

export async function saveMixer(seasonId: string, preview: MixerPreview) {
  const { error } = await supabase.rpc('save_and_generate_mixer_plan_atomic', {
    p_season_id: seasonId, p_plan: preview.plan,
    p_expected_rating_revision: preview.revision, p_expected_rating_fingerprint: preview.fingerprint,
    p_expected_plan_hash: preview.hash,
  })
  if (error) throw new Error(error.message)
}

export async function mixerBetCount(matchId: string): Promise<number> {
  const { data, error } = await supabase.rpc('mixer_match_bet_count', { p_match_id: matchId })
  if (error) throw error
  return data
}

export async function replaceMixerPlayer(match: Match, outgoing: string, incoming: string, bets: number, revision: number) {
  const { error } = await supabase.rpc('replace_mixer_match_player', {
    p_match_id: match.id, p_outgoing_player_id: outgoing, p_incoming_player_id: incoming,
    p_expected_home: match.home_pool_player_ids, p_expected_away: match.away_pool_player_ids,
    p_expected_bet_count: bets, p_expected_lineup_revision: revision,
  })
  if (error) throw error
}
