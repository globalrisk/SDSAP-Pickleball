import { supabase } from './supabase'
import { fetchAllPages } from './pagination'
import { type LeagueDuelDraft } from './leagueTeamDuel'
import type { SeasonFormat, TeamWithPlayers } from '../types'
import { fetchPlayerPool, fetchTeamsWithPlayers } from './api'
import { generateLeagueDuelDraftCandidates } from './leagueTeamDuel'
import { buildTierMatchedDuelSchedule, compareDuelPlayers } from './leagueDuelSchedule'
import { partnershipKey } from './balanceTeams'
import { fetchSeasonRosterIds } from './seasonRosterApi'
import { isSeasonForecastBalanced } from './seasonForecast'
import { duelPlanMatchesInput, hasUniqueDuelMatchups, isCurrentDuelPlan, type FlexibleDuelPlan } from './flexibleDuel'
import { DEFAULT_TEAM_COLORS, isTeamColor } from './teamColors'

export async function replaceLeagueDuelMatchPlayer(
  matchId: string,
  outgoingPlayerId: string,
  incomingPlayerId: string,
  expectedHome: string[],
  expectedAway: string[],
): Promise<void> {
  const { error } = await supabase.rpc('replace_league_duel_match_player', {
    p_match_id: matchId,
    p_outgoing_player_id: outgoingPlayerId,
    p_incoming_player_id: incomingPlayerId,
    p_expected_home: expectedHome,
    p_expected_away: expectedAway,
  })
  if (error) throw error
}

export async function fetchFlexibleDuelContext(leagueId: string, seasonId: string) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const context = await fetchLeagueDuelDraftContext(leagueId, seasonId)
    const [pool, rosterIds] = await Promise.all([fetchPlayerPool(leagueId, 'balancing'), fetchSeasonRosterIds(seasonId)])
    const { data: after, error } = await supabase.rpc('league_duel_rating_snapshot', { p_league_id: leagueId })
    if (error) throw error
    if (after?.revision !== context.revision || after?.fingerprint !== context.fingerprint) continue
    const selected = pool.filter(p => rosterIds.includes(p.id))
    if (selected.length !== rosterIds.length) throw new Error('Every selected player must belong to this league.')
    return { ...context, pool: selected, rosterIds, key: JSON.stringify([seasonId, [...rosterIds].sort(), context.revision, context.fingerprint, context.partnerHistory.map(s => [...s].sort())]) }
  }
  throw new Error('DUEL_STALE_DRAFT')
}

export async function saveFlexibleDuelPlan(seasonId: string, plan: FlexibleDuelPlan, names: [string, string], revision: number, fingerprint: string, expectedHash: string | null, generate: boolean, colors?: [string, string]): Promise<{ hash: string; count: number }> {
  if (!isCurrentDuelPlan(plan)) throw new Error('DUEL_STALE_DRAFT: Run a fresh schedule search before saving or generating.')
  if (!hasUniqueDuelMatchups(plan.option.games)) throw new Error('DUEL_DUPLICATE_MATCH: The same four players can play together only once per season.')
  if (colors?.some(color => !isTeamColor(color))) throw new Error('Choose valid team colors.')
  const { data, error } = await supabase.rpc(generate ? 'save_and_generate_league_duel_plan_atomic' : 'save_league_duel_plan_atomic', {
    p_season_id: seasonId, p_plan: plan, p_names: names.map(n => n.trim()), p_expected_rating_revision: revision,
    p_expected_rating_fingerprint: fingerprint, p_expected_plan_hash: expectedHash,
    ...(colors ? { p_colors: colors } : {}),
  })
  if (error) throw error
  return data
}

export async function setSeasonFormat(seasonId: string, format: SeasonFormat): Promise<void> {
  const { error } = await supabase.rpc('set_season_format_atomic', { p_season_id: seasonId, p_format: format })
  if (error) throw error
}

export async function renameLeagueDuelTeam(seasonId: string, teamId: string, name: string): Promise<void> {
  return saveTeamAppearance(seasonId, teamId, name)
}

export async function saveTeamAppearance(seasonId: string, teamId: string, name: string, color?: string): Promise<void> {
  const trimmed = name.trim()
  if (!trimmed || trimmed.length > 120) throw new Error('Team names must contain between 1 and 120 characters.')
  if (color !== undefined && !isTeamColor(color)) throw new Error('Choose a valid team color.')
  const { error } = await supabase.from('teams').update({ name: trimmed, ...(color !== undefined ? { color } : {}) })
    .eq('id', teamId).eq('season_id', seasonId).select('id').single()
  if (error) throw error
}

export async function clearUnplayedLeagueDuelFixtures(seasonId: string, expectedMatchIds: string[]): Promise<number> {
  const { data, error } = await supabase.rpc('clear_unplayed_league_duel_fixtures_atomic', {
    p_season_id: seasonId, p_expected_match_ids: expectedMatchIds,
  })
  if (error) throw error
  return data as number
}

export async function fetchLeagueDuelDraftContext(leagueId: string, seasonId: string) {
  const [revision, history] = await Promise.all([
    supabase.rpc('league_duel_rating_snapshot', { p_league_id: leagueId }),
    supabase.rpc('league_duel_partner_history', { p_season_id: seasonId }),
  ])
  if (revision.error) throw revision.error
  if (history.error) throw history.error
  const previous = history.data as { leagueId: string; seasonIds: string[]; partnerships: Array<{ poolPlayerIds: [string, string]; seasonIds: string[] }> } | null
  if (!previous || previous.leagueId !== leagueId || !Array.isArray(previous.seasonIds) || !Array.isArray(previous.partnerships)) {
    throw new Error('Previous partnership history could not be loaded.')
  }
  const partnerHistory = previous.seasonIds.map((id) => new Set(previous.partnerships
    .filter((pair) => pair.seasonIds.includes(id)).map((pair) => partnershipKey(...pair.poolPlayerIds))))
  const snapshot = revision.data as { revision: number; fingerprint: string } | null
  if (!snapshot) throw new Error('League rating state was not found')
  return { revision: snapshot.revision, fingerprint: snapshot.fingerprint, partnerHistory, historySeasonIds: previous.seasonIds }
}

export async function fetchLeagueDuelDraftPreview(leagueId: string, seasonId: string, _rosterIds: string[]) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const context = await fetchLeagueDuelDraftContext(leagueId, seasonId)
    const [pool, rosterIds] = await Promise.all([fetchPlayerPool(leagueId, 'balancing'), fetchSeasonRosterIds(seasonId)])
    const { data: after, error } = await supabase.rpc('league_duel_rating_snapshot', { p_league_id: leagueId })
    if (error) throw error
    if (after?.revision !== context.revision || after?.fingerprint !== context.fingerprint) continue
    const ids = new Set(rosterIds)
    const selected = pool.filter((p) => ids.has(p.id))
    if (ids.size !== rosterIds.length || selected.length !== rosterIds.length) throw new Error('Every selected player must belong to this league.')
    const candidates = generateLeagueDuelDraftCandidates(selected, context.partnerHistory)
    const snapshotKey = JSON.stringify(['season-forecast-55-45-v2', seasonId, [...rosterIds].sort(), context.revision, context.fingerprint,
      context.historySeasonIds, context.partnerHistory.map((pairs) => [...pairs].sort())])
    return { ...context, rosterIds, snapshotKey, candidates, drafts: [candidates.balance[0], candidates.opponent_variety[0]].filter((draft): draft is LeagueDuelDraft => !!draft) }
  }
  throw new Error('DUEL_STALE_DRAFT: League ratings changed. Refresh draft options first.')
}

export async function saveLeagueDuelDraft(seasonId: string, draft: LeagueDuelDraft, names: [string, string], revision: number, fingerprint: string, colors: [string, string] = DEFAULT_TEAM_COLORS): Promise<void> {
  if (colors.some(color => !isTeamColor(color))) throw new Error('Choose valid team colors.')
  if (!isSeasonForecastBalanced(draft.schedule.seasonForecast)) throw new Error('DUEL_SEASON_BALANCE: Refresh and choose a draft within 55/45 before saving.')
  const { error } = await supabase.rpc('save_league_duel_draft_atomic', {
    p_season_id: seasonId, p_expected_rating_revision: revision,
    p_expected_rating_fingerprint: fingerprint,
    p_priority: draft.priority,
    p_squads: draft.squads.map((players, i) => ({ name: names[i].trim(), color: colors[i], poolPlayerIds: players.map((p) => p.id) })),
  })
  if (error) throw error
}

export async function generateLeagueDuelSeasonMatches(seasonId: string): Promise<number> {
  const season = await supabase.from('seasons').select('league_id, duel_schedule_mode, duel_draft_priority').eq('id', seasonId).single()
  if (season.error) throw season.error
  if (season.data.duel_schedule_mode === 'flexible') {
    const stored = await supabase.from('seasons').select('duel_draft_plan,duel_draft_plan_hash').eq('id', seasonId).single()
    if (stored.error) throw stored.error
    const plan = stored.data.duel_draft_plan as FlexibleDuelPlan | null
    if (!plan) throw new Error('DUEL_STALE_DRAFT: Select a new plan first.')
    const [context, teams] = await Promise.all([fetchFlexibleDuelContext(season.data.league_id, seasonId), fetchTeamsWithPlayers(seasonId)])
    if (!duelPlanMatchesInput(plan, context.key)) throw new Error('DUEL_STALE_DRAFT: Search and save a current plan first.')
    const names = plan.squads.map(s => teams.find(t => t.players.some(p => p.pool_player_id === s[0]))?.name ?? '') as [string, string]
    return (await saveFlexibleDuelPlan(seasonId, plan, names, context.revision, context.fingerprint, stored.data.duel_draft_plan_hash, true)).count
  }
  if (season.data.duel_schedule_mode !== 'tier_matched') throw new Error('DUEL_STALE_DRAFT: Refresh and save a tier-matched draft first.')
  const snapshot = await supabase.rpc('league_duel_rating_snapshot', { p_league_id: season.data.league_id })
  if (snapshot.error) throw snapshot.error
  if (!snapshot.data) throw new Error('League rating state was not found')
  const [teams, pool, fixtures] = await Promise.all([
    fetchTeamsWithPlayers(seasonId), fetchPlayerPool(season.data.league_id, 'balancing'),
    fetchAllPages((from, to) => supabase.from('matches').select('id').eq('season_id', seasonId).order('id').range(from, to)),
  ])
  if (fixtures.error) throw fixtures.error
  if (fixtures.data?.length) throw new Error('This season already has matches')
  if (teams.length !== 2) throw new Error('Save two squads first')
  const byId = new Map(pool.map((player) => [player.id, player]))
  const ratedSquad = (team: TeamWithPlayers) => team.players.map((player) => {
    const rated = byId.get(player.pool_player_id)
    if (!rated) throw new Error('DUEL_STALE_DRAFT: A squad player is no longer available.')
    return rated
  }).sort(compareDuelPlayers)
  const rated = teams.map(ratedSquad)
  if (compareDuelPlayers(rated[0]![0]!, rated[1]![0]!) > 0) { teams.reverse(); rated.reverse() }
  const priority = season.data.duel_draft_priority ?? 'opponent_variety'
  const schedule = buildTierMatchedDuelSchedule([rated[0]!, rated[1]!], priority)
  if (!isSeasonForecastBalanced(schedule.seasonForecast)) throw new Error('DUEL_SEASON_BALANCE: Refresh and save a draft within 55/45 before generating fixtures.')
  const { data, error } = await supabase.rpc('generate_league_duel_matches_atomic', {
    p_season_id: seasonId, p_expected_rating_revision: snapshot.data.revision,
    p_expected_rating_fingerprint: snapshot.data.fingerprint,
    p_expected_draft_priority: priority,
    p_matches: schedule.games.map((game) => ({ ...game, homeTeamId: teams[0]!.id, awayTeamId: teams[1]!.id })),
  })
  if (error) throw error
  return data as number
}
