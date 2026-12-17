import { hasRank, ladder, usesRanked, type Entry } from './ranked'
import { readSeasons, archivedRows } from './rankedSeasons'
import { rankedHistory, rankedGames } from './rankedHistory'
import { supabase } from './supabase'
import {
  buildRankingRows,
  TRUESKILL_DEFAULTS,
} from './ratings'
import { buildRatingsReplacement, type PendingRatingMatch } from './ratingRepository'
import { fetchAllPages } from './pagination'
import { buildRoundRobinMatches } from './schedule'
import { generateLeagueDuelSeasonMatches } from './leagueTeamDuelApi'
import { validateTeamDuelScore } from './teamDuelSchedule'
import { assertReviewedDuelLineup, type DuelMatchLineup } from './duelMatchReplacement'
import { partnershipKey } from './balanceTeams'
import { validateForfeitTeam, validateMatchResult } from './matchResultValidation'
import { computePlayerFunStats } from './engagement'
import { buildPlayerMatchEvents } from './playerMatches'
import { computePlayerRivalries } from './rivalries'
import { computeSeasonRecap, type RatingHistoryRow } from './seasonRecap'
import type { MatchResultSnapshot } from './matchSaveRecovery'
import type { BetCorrection } from './betsApi'
import type {
  MatchWithTeams,
  MatchLiveStatus,
  PlayerProfile,
  PlayerRankingRow,
  PlayerTitle,
  PoolPlayer,
  RatingHistoryPoint,
  Season,
  SeasonFormat,
  SeasonRecap,
  Team,
  TeamWithPlayers,
} from '../types'

const MATCH_SELECT = `
  *,
  home_team:teams!matches_home_team_id_fkey(id, name, color, players(name, pool_player_id, is_present, duel_rank)),
  away_team:teams!matches_away_team_id_fkey(id, name, color, players(name, pool_player_id, is_present, duel_rank)),
  winner:teams!matches_winner_team_id_fkey(id, name, color)
`

type LeaguePlayerRow = {
  pool_player_id: string
  status: PoolPlayer['status']
  rating: number
  rating_deviation: number
  volatility: number
  initial_rating: number
  created_at: string
  player_pool: { id: string; name: string; avatar_url?: string | null; created_at: string } | { id: string; name: string; avatar_url?: string | null; created_at: string }[]
}

function mapLeaguePlayer(row: LeaguePlayerRow): PoolPlayer {
  const identity = Array.isArray(row.player_pool) ? row.player_pool[0] : row.player_pool
  return {
    id: row.pool_player_id,
    name: identity?.name ?? '',
    avatar_url: identity?.avatar_url ?? null,
    status: row.status,
    rating: row.rating,
    rating_deviation: row.rating_deviation,
    volatility: row.volatility,
    initial_rating: row.initial_rating,
    created_at: identity?.created_at ?? row.created_at,
  }
}

function joinedOne<T>(value: T | T[] | null): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value
}

export async function fetchSeasons(leagueId: string): Promise<Season[]> {
  const { data, error } = await fetchAllPages((from, to) => supabase
    .from('seasons')
    .select('*')
    .eq('league_id', leagueId)
    .order('starts_at', { ascending: false })
    .order('id')
    .range(from, to),
  )

  if (error) throw error
  return data ?? []
}

export async function fetchActiveSeason(leagueId: string): Promise<Season | null> {
  const { data, error } = await supabase
    .from('seasons')
    .select('*')
    .eq('league_id', leagueId)
    .eq('status', 'active')
    .maybeSingle()

  if (error) throw error
  return data
}

export async function createSeason(name: string, leagueId: string, format: SeasonFormat = 'round_robin'): Promise<Season> {
  const { data, error } = await supabase
    .from('seasons')
    .insert({ name, league_id: leagueId, status: 'active', format })
    .select()
    .single()

  if (error) throw error
  return data
}

export async function archiveSeason(seasonId: string, fingerprint?: string): Promise<Season> {
  const { data, error } = await supabase.rpc('archive_season_with_pickle_points', {
    p_season_id: seasonId, p_expected_preview: fingerprint ?? null,
  })
  if (error) throw error
  return data.season as Season
}

export async function fetchPlayerRankings(leagueId: string): Promise<PlayerRankingRow[]> {
  const seasons = await readSeasons(leagueId)
  const active = seasons.at(-1)
  if (usesRanked(leagueId) && !active) return []
  if (active?.ended_at) {
    const rows = archivedRows(seasons)
    const ids = rows.map((row) => row.id)
    if (ids.length === 0) return rows
    const { data: avatars, error: avatarError } = await fetchAllPages((from, to) => supabase
      .from('player_pool')
      .select('id, avatar_url')
      .in('id', ids)
      .order('id')
      .range(from, to))
    if (avatarError) return rows
    const avatarById = new Map((avatars ?? []).map((row) => [row.id, row.avatar_url ?? null]))
    return rows.map((row) => {
      const avatarUrl = avatarById.get(row.id) ?? null
      if (avatarUrl) return { ...row, avatarUrl }
      const next = { ...row }
      delete next.avatarUrl
      return next
    })
  }
  const [games, poolResult, historyResult, titles] = await Promise.all([
    active ? rankedGames(leagueId, active) : null,
    fetchAllPages((from, to) => supabase
      .from('league_players')
      .select('pool_player_id, status, rating, rating_deviation, volatility, initial_rating, created_at, player_pool!inner(id, name, avatar_url, created_at)')
      .eq('league_id', leagueId)
      .order('pool_player_id').range(from, to)),
    fetchAllPages((from, to) => supabase
      .from('rating_history')
      .select('pool_player_id, match_id, rating')
      .eq('league_id', leagueId)
      .not('match_id', 'is', null)
      .order('sequence').order('id').range(from, to)),
    fetchPlayerTitlesMap(leagueId),
  ])
  if (poolResult.error) throw poolResult.error
  if (historyResult.error) throw historyResult.error
  const matchCounts = new Map<string, number>()
  for (const row of historyResult.data ?? []) {
    matchCounts.set(row.pool_player_id, (matchCounts.get(row.pool_player_id) ?? 0) + 1)
  }
  const pool = ((poolResult.data ?? []) as unknown as LeaguePlayerRow[]).map(mapLeaguePlayer)
  const rows = games && active ? ladder(pool, historyResult.data as Entry[], games, active.number, seasons) : buildRankingRows(pool, matchCounts)
  return rows.map((row) => ({
    ...row,
    title: titles.get(row.id) ?? null,
  }))
}

/** Badges are chosen by players or administrators, never inferred from match results. */
export async function fetchPlayerTitlesMap(leagueId: string): Promise<Map<string, PlayerTitle>> {
  const { data, error } = await fetchAllPages((from, to) => supabase
    .from('league_players').select('pool_player_id, badge')
    .eq('league_id', leagueId).order('pool_player_id').range(from, to))
  if (error) throw error
  return new Map((data ?? []).filter(row => row.badge).map(row => [row.pool_player_id, { label: row.badge }]))
}

export async function updatePlayerBadge(leagueId: string, playerId: string, label: string): Promise<void> {
  const { error } = await supabase.rpc('set_player_badge', {
    p_league_id: leagueId, p_player_id: playerId, p_badge: label.trim() || null,
  })
  if (error) throw error
}

export async function fetchPlayerProfile(
  leagueId: string,
  poolPlayerId: string,
): Promise<PlayerProfile> {
  const { data: playerRow, error: playerError } = await supabase
    .from('league_players')
    .select('pool_player_id, status, rating, rating_deviation, volatility, initial_rating, created_at, player_pool!inner(id, name, avatar_url, created_at)')
    .eq('league_id', leagueId)
    .eq('pool_player_id', poolPlayerId)
    .single()
  if (playerError) throw playerError
  const player = mapLeaguePlayer(playerRow as unknown as LeaguePlayerRow)

  const rankings = await fetchPlayerRankings(leagueId)
  const ranking = rankings.find((row) => row.id === poolPlayerId)
  const rank = ranking?.rank ?? null
  const title = ranking?.title ?? null

  const { data: historyRows, error: historyError } = await fetchAllPages((from, to) => supabase
    .from('rating_history')
    .select('id, match_id, rating, rating_deviation, recorded_at, sequence')
    .eq('league_id', leagueId)
    .eq('pool_player_id', poolPlayerId)
    .order('sequence')
    .order('id')
    .range(from, to),
  )
  if (historyError) throw historyError

  const { data: poolNames, error: poolNamesError } = await fetchAllPages((from, to) => supabase
    .from('player_pool')
    .select('id, name')
    .order('id')
    .range(from, to),
  )
  if (poolNamesError) throw poolNamesError
  const nameById = new Map((poolNames ?? []).map((row) => [row.id, row.name]))

  const { data: resultMatches, error: resultError } = await fetchAllPages((from, to) => supabase
    .from('matches')
    .select(
      'id, season_id, round_number, winner_team_id, home_team_id, away_team_id, home_score, away_score, home_pool_player_ids, away_pool_player_ids, result_recorded_at, seasons!inner(name, starts_at, league_id)',
    )
    .eq('seasons.league_id', leagueId)
    .eq('status', 'completed')
    .order('result_recorded_at')
    .order('id')
    .range(from, to),
  )
  if (resultError) throw resultError

  const teamIds = [
    ...new Set(
      (resultMatches ?? []).flatMap((match) => [
        match.home_team_id,
        match.away_team_id,
      ]),
    ),
  ]
  const rosterByTeam = new Map<
    string,
    { name: string; pool_player_id: string }[]
  >()
  if (teamIds.length > 0) {
    const { data: rosterRows, error: rosterError } = await fetchAllPages((from, to) => supabase
      .from('players')
      .select('team_id, name, pool_player_id')
      .in('team_id', teamIds)
      .order('id')
      .range(from, to),
    )
    if (rosterError) throw rosterError
    for (const row of rosterRows ?? []) {
      const list = rosterByTeam.get(row.team_id) ?? []
      list.push({ name: row.name, pool_player_id: row.pool_player_id })
      rosterByTeam.set(row.team_id, list)
    }
  }

  const resolveIds = (match: {
    home_team_id: string
    away_team_id: string
    home_pool_player_ids: string[] | null
    away_pool_player_ids: string[] | null
  }) => {
    const homeFromSnap = match.home_pool_player_ids ?? []
    const awayFromSnap = match.away_pool_player_ids ?? []
    return {
      homeIds:
        homeFromSnap.length > 0
          ? homeFromSnap
          : (rosterByTeam.get(match.home_team_id) ?? []).map(
              (player) => player.pool_player_id,
            ),
      awayIds:
        awayFromSnap.length > 0
          ? awayFromSnap
          : (rosterByTeam.get(match.away_team_id) ?? []).map(
              (player) => player.pool_player_id,
            ),
    }
  }

  const playerMatches = (resultMatches ?? [])
    .filter((match) => {
      const { homeIds, awayIds } = resolveIds(match)
      return homeIds.includes(poolPlayerId) || awayIds.includes(poolPlayerId)
    })
    .slice()
    .sort((a, b) => {
      const seasonA = Array.isArray(a.seasons) ? a.seasons[0] : a.seasons
      const seasonB = Array.isArray(b.seasons) ? b.seasons[0] : b.seasons
      const startsA = (seasonA as { starts_at?: string } | null)?.starts_at ?? ''
      const startsB = (seasonB as { starts_at?: string } | null)?.starts_at ?? ''
      const seasonDiff = startsA.localeCompare(startsB)
      if (seasonDiff !== 0) return seasonDiff
      const recordedA = a.result_recorded_at ?? ''
      const recordedB = b.result_recorded_at ?? ''
      const recordedDiff = recordedA.localeCompare(recordedB)
      if (recordedDiff !== 0) return recordedDiff
      return a.id.localeCompare(b.id)
    })

  let wins = 0
  let losses = 0
  const form: ('W' | 'L')[] = []
  const resultByMatchId = new Map<string, 'W' | 'L'>()
  const partnerByMatchId = new Map<string, string>()
  const opponentsByMatchId = new Map<string, string[]>()
  const matchMeta = new Map<
    string,
    {
      roundNumber: number
      scoreLabel: string | null
      seasonId: string
      seasonName: string | null
      seasonStartsAt: string | null
      resultRecordedAt: string | null
    }
  >()

  for (const match of playerMatches) {
    const { homeIds, awayIds } = resolveIds(match)
    const onHome = homeIds.includes(poolPlayerId)
    const won =
      (onHome && match.winner_team_id === match.home_team_id) ||
      (!onHome && match.winner_team_id === match.away_team_id)

    if (won) wins += 1
    else losses += 1
    form.push(won ? 'W' : 'L')
    resultByMatchId.set(match.id, won ? 'W' : 'L')

    const teammates = (onHome ? homeIds : awayIds).filter(
      (id: string) => id !== poolPlayerId,
    )
    const foeIds = onHome ? awayIds : homeIds
    partnerByMatchId.set(
      match.id,
      teammates[0] ? (nameById.get(teammates[0]) ?? '?') : '?',
    )
    opponentsByMatchId.set(
      match.id,
      foeIds.map((id: string) => nameById.get(id) ?? '?'),
    )
    const seasonJoin = match.seasons as
      | { name: string; starts_at: string }
      | { name: string; starts_at: string }[]
      | null
    const season = Array.isArray(seasonJoin) ? seasonJoin[0] : seasonJoin
    matchMeta.set(match.id, {
      roundNumber: match.round_number,
      scoreLabel:
        match.home_score != null && match.away_score != null
          ? `${match.home_score}-${match.away_score}`
          : null,
      seasonId: match.season_id,
      seasonName: season?.name ?? null,
      seasonStartsAt: season?.starts_at ?? null,
      resultRecordedAt: match.result_recorded_at,
    })
  }

  const raw: RatingHistoryPoint[] = (historyRows ?? []).map((row) => {
    const meta = row.match_id ? matchMeta.get(row.match_id) : undefined
    return {
      id: row.id,
      matchId: row.match_id,
      rating: row.rating,
      ratingDeviation: row.rating_deviation,
      recordedAt: row.recorded_at,
      sequence: row.sequence,
      roundNumber: meta?.roundNumber ?? null,
      seasonId: meta?.seasonId ?? null,
      seasonName: meta?.seasonName ?? null,
      seasonStartsAt: meta?.seasonStartsAt ?? null,
      resultRecordedAt: meta?.resultRecordedAt ?? null,
      result: row.match_id ? resultByMatchId.get(row.match_id) ?? null : null,
      partnerName: row.match_id ? partnerByMatchId.get(row.match_id) ?? null : null,
      opponentNames: row.match_id ? opponentsByMatchId.get(row.match_id) ?? [] : [],
      scoreLabel: meta?.scoreLabel ?? null,
    }
  })

  const ranked = ranking?.ranked
  const pending = usesRanked(leagueId) && !hasRank(ranked)
  const history = ranked ? rankedHistory(ranked,raw) : pending
    ? raw.filter(p=>p.matchId).map(p=>({...p,legacy:true,rating:0,ratingDeviation:0})) : raw
  const played = wins + losses
  const startRating = history[0]?.rating ?? player.initial_rating

  // Rivalries: use MatchWithTeams-shaped rows with snapshot or roster fallback
  const rivalryMatches = (resultMatches ?? []).map((match) => {
    const seasonJoin = match.seasons as
      | { name: string; starts_at: string }
      | { name: string; starts_at: string }[]
      | null
    const season = Array.isArray(seasonJoin) ? seasonJoin[0] : seasonJoin
    const homeSnap = match.home_pool_player_ids ?? []
    const awaySnap = match.away_pool_player_ids ?? []
    const homePlayers =
      homeSnap.length > 0
        ? homeSnap.map((id: string) => ({
            name: nameById.get(id) ?? '?',
            pool_player_id: id,
          }))
        : (rosterByTeam.get(match.home_team_id) ?? [])
    const awayPlayers =
      awaySnap.length > 0
        ? awaySnap.map((id: string) => ({
            name: nameById.get(id) ?? '?',
            pool_player_id: id,
          }))
        : (rosterByTeam.get(match.away_team_id) ?? [])
    return {
      ...match,
      status: 'completed' as const,
      live_status: 'available' as const,
      live_court_number: null,
      round_number: match.round_number,
      created_at: '',
      home_team: {
        id: match.home_team_id,
        name: '',
        color: '',
        players: homePlayers,
      },
      away_team: {
        id: match.away_team_id,
        name: '',
        color: '',
        players: awayPlayers,
      },
      winner: null,
      seasons: season,
    } as MatchWithTeams
  })

  const seasonNameById = new Map<string, string>()
  for (const match of resultMatches ?? []) {
    const seasonJoin = match.seasons as
      | { name: string }
      | { name: string }[]
      | null
    const season = Array.isArray(seasonJoin) ? seasonJoin[0] : seasonJoin
    if (season?.name) seasonNameById.set(match.season_id, season.name)
  }

  const rivalryEvents = buildPlayerMatchEvents({
    poolPlayerId,
    matches: rivalryMatches,
    nameById,
    seasonNameById,
  })
  const rivalries = computePlayerRivalries({
    events: rivalryEvents,
    nameById,
  })

  return {
    id: player.id,
    name: player.name,
    avatarUrl: player.avatar_url ?? null,
    ranked,
    rating: pending ? 0 : ranked?.rp ?? player.rating,
    ratingDeviation: ranked || pending ? 0 : player.rating_deviation,
    initialRating: pending ? 0 : ranked ? ranked.openings[ranked.q]! : player.initial_rating,
    rank,
    provisional: ranking?.provisional ?? true,
    played,
    wins,
    losses,
    winRate: played > 0 ? wins / played : 0,
    form: form.slice(-5),
    ratingDelta: pending ? 0 : ranked ? ranked.rp - ranked.openings[ranked.q]! : player.rating - startRating,
    history,
    funStats: computePlayerFunStats(history),
    title,
    rivalries,
  }
}

async function fetchTeamPoolPlayerIds(
  homeTeamId: string,
  awayTeamId: string,
): Promise<{ homeIds: string[]; awayIds: string[] }> {
  const { data, error } = await fetchAllPages((from, to) => supabase
    .from('players')
    .select('team_id, pool_player_id')
    .in('team_id', [homeTeamId, awayTeamId])
    .order('id')
    .range(from, to),
  )

  if (error) throw error

  const homeIds = (data ?? [])
    .filter((row) => row.team_id === homeTeamId)
    .map((row) => row.pool_player_id)
  const awayIds = (data ?? [])
    .filter((row) => row.team_id === awayTeamId)
    .map((row) => row.pool_player_id)

  return { homeIds, awayIds }
}

export async function recomputeAllRatings(leagueId: string): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { historyRows, playerRatings, expectedRevision } = await buildRatingsReplacement(supabase, leagueId)
    const rpcArgs = {
      p_league_id: leagueId,
      p_history_rows: historyRows,
      p_player_ratings: playerRatings,
      p_expected_revision: expectedRevision,
    }
    const { error } = await supabase.rpc('replace_ratings_atomic', rpcArgs)
    if (!error) return
    if (!isRatingRevisionConflict(error) || attempt === 2) throw error
  }
}

interface AtomicMatchSave {
  matchId: string
  status: 'completed' | 'forfeit' | 'scheduled'
  winnerTeamId: string | null
  homeScore: number | null
  awayScore: number | null
  homePoolPlayerIds: string[] | null
  awayPoolPlayerIds: string[] | null
  resultRecordedAt: string | null
}

function isRatingRevisionConflict(error: { code?: string; message?: string }): boolean {
  return error.code === '40001' || error.message?.includes('Rating revision conflict') === true
}

async function saveMatchAndRatingsAtomic(
  leagueId: string,
  match: AtomicMatchSave,
  pending: PendingRatingMatch,
  correction?: BetCorrection,
): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { historyRows, playerRatings, expectedRevision } =
      await buildRatingsReplacement(supabase, leagueId, pending)
    const rpcArgs = {
      p_league_id: leagueId,
      p_match_id: match.matchId,
      p_status: match.status,
      p_winner_team_id: match.winnerTeamId,
      p_home_score: match.homeScore,
      p_away_score: match.awayScore,
      p_home_pool_player_ids: match.homePoolPlayerIds,
      p_away_pool_player_ids: match.awayPoolPlayerIds,
      p_result_recorded_at: match.resultRecordedAt,
      p_history_rows: historyRows,
      p_player_ratings: playerRatings,
      p_expected_revision: expectedRevision,
    }
    const { error } = await supabase.rpc(correction ? 'correct_pickle_match_result' : 'save_match_and_ratings_atomic', {
      ...rpcArgs,
      ...(correction ? { p_reason: correction.reason, p_result_fingerprint: correction.fingerprint, p_settlement_revision: correction.revision, p_request_id: correction.requestId } : {}),
    })
    if (!error) return
    if (!isRatingRevisionConflict(error) || attempt === 2) throw error
  }
}

export async function fetchPlayerPool(leagueId: string): Promise<PoolPlayer[]> {
  const { data, error } = await fetchAllPages((from, to) => supabase
    .from('league_players')
    .select('pool_player_id, status, rating, rating_deviation, volatility, initial_rating, created_at, player_pool!inner(id, name, avatar_url, created_at)')
    .eq('league_id', leagueId)
    .order('pool_player_id')
    .range(from, to),
  )

  if (error) throw error
  return ((data ?? []) as unknown as LeaguePlayerRow[])
    .map(mapLeaguePlayer)
    .sort((a, b) => a.name.localeCompare(b.name))
}

export async function createPoolPlayer(
  leagueId: string,
  name: string,
  initialRating: number = TRUESKILL_DEFAULTS.rating,
): Promise<PoolPlayer> {
  const rating = Math.round(
    Math.min(2500, Math.max(800, Number.isFinite(initialRating) ? initialRating : 1500)),
  )

  const { data, error } = await supabase
    .from('player_pool')
    .insert({
      name: name.trim(),
      status: 'active',
      rating,
      initial_rating: rating,
      rating_deviation: TRUESKILL_DEFAULTS.rd,
      volatility: TRUESKILL_DEFAULTS.volatility,
    })
    .select()
    .single()

  if (error) throw error

  const { error: membershipError } = await supabase.rpc('add_existing_player_to_league', {
    p_league_id: leagueId,
    p_pool_player_id: data.id,
    p_initial_rating: rating,
  })
  if (membershipError) throw membershipError

  return {
    ...data,
    status: 'active',
    rating,
    initial_rating: rating,
    rating_deviation: TRUESKILL_DEFAULTS.rd,
    volatility: TRUESKILL_DEFAULTS.volatility,
  }
}

export async function updatePoolPlayer(id: string, name: string): Promise<void> {
  const { error } = await supabase
    .from('player_pool')
    .update({ name: name.trim() })
    .eq('id', id)

  if (error) throw error
}

export async function updatePoolPlayerStatus(
  leagueId: string,
  id: string,
  status: 'active' | 'inactive',
): Promise<void> {
  if (status === 'inactive') {
    const { data: activeSeasons, error: seasonError } = await fetchAllPages((from, to) => supabase
      .from('seasons')
      .select('id')
      .eq('league_id', leagueId)
      .eq('status', 'active')
      .order('id')
      .range(from, to),
    )
    if (seasonError) throw seasonError

    const activeSeasonIds = (activeSeasons ?? []).map((season) => season.id)
    if (activeSeasonIds.length > 0) {
      const { data: assignedRows, error: assignedError } = await fetchAllPages((from, to) => supabase
        .from('players')
        .select('id, teams!inner(season_id)')
        .eq('pool_player_id', id)
        .in('teams.season_id', activeSeasonIds)
        .order('id')
        .range(from, to),
      )

      if (assignedError) throw assignedError
      if ((assignedRows ?? []).length > 0) {
        throw new Error(
          'Player is on a team in the current season and cannot be set inactive',
        )
      }
    }
  }

  const { error } = await supabase
    .from('league_players')
    .update({ status })
    .eq('league_id', leagueId)
    .eq('pool_player_id', id)

  if (error) throw error
}

export async function deletePoolPlayer(leagueId: string, id: string): Promise<void> {
  const { data: leagueSeasons, error: seasonsError } = await fetchAllPages((from, to) => supabase
    .from('seasons')
    .select('id')
    .eq('league_id', leagueId)
    .order('id')
    .range(from, to),
  )
  if (seasonsError) throw seasonsError
  const seasonIds = (leagueSeasons ?? []).map((season) => season.id)

  if (seasonIds.length > 0) {
    const { count, error: countError } = await supabase
      .from('players')
      .select('id', { count: 'exact', head: true })
      .eq('pool_player_id', id)
      .in('season_id', seasonIds)

    if (countError) throw countError
    if ((count ?? 0) > 0) {
      throw new Error('Player is assigned to a team and cannot be deleted')
    }
  }

  const { error } = await supabase
    .from('league_players')
    .delete()
    .eq('league_id', leagueId)
    .eq('pool_player_id', id)
  if (error) throw error
}

export async function fetchAssignedPoolPlayerIds(seasonId: string): Promise<string[]> {
  const { data, error } = await fetchAllPages((from, to) => supabase
    .from('players')
    .select('pool_player_id, teams!inner(season_id)')
    .eq('teams.season_id', seasonId)
    .order('id')
    .range(from, to),
  )

  if (error) throw error
  return (data ?? []).map((row) => row.pool_player_id)
}

async function loadPoolPlayersByIds(
  seasonId: string,
  ids: string[],
): Promise<Map<string, PoolPlayer>> {
  const uniqueIds = [...new Set(ids)]
  if (uniqueIds.length === 0) return new Map()

  const { data: season, error: seasonError } = await supabase
    .from('seasons')
    .select('league_id')
    .eq('id', seasonId)
    .single()
  if (seasonError) throw seasonError

  const { data, error } = await fetchAllPages((from, to) => supabase
    .from('league_players')
    .select('pool_player_id, status, rating, rating_deviation, volatility, initial_rating, created_at, player_pool!inner(id, name, created_at)')
    .eq('league_id', season.league_id)
    .in('pool_player_id', uniqueIds)
    .order('pool_player_id')
    .range(from, to),
  )

  if (error) throw error

  const players = ((data ?? []) as unknown as LeaguePlayerRow[]).map(mapLeaguePlayer)
  return new Map(players.map((player) => [player.id, player]))
}

async function assertPoolPlayersAvailable(
  seasonId: string,
  poolPlayerIds: string[],
  excludeTeamId?: string,
): Promise<Map<string, PoolPlayer>> {
  if (poolPlayerIds.length !== 2) {
    throw new Error('A team must have exactly 2 players')
  }

  if (new Set(poolPlayerIds).size !== poolPlayerIds.length) {
    throw new Error('Team players must be different people')
  }

  const poolById = await loadPoolPlayersByIds(seasonId, poolPlayerIds)
  for (const id of poolPlayerIds) {
    const player = poolById.get(id)
    if (!player) {
      throw new Error('One or more selected players were not found in the pool')
    }
    if (player.status !== 'active') {
      throw new Error('Only active players can be assigned to teams')
    }
  }

  const { data: assignedRows, error } = await fetchAllPages((from, to) => supabase
    .from('players')
    .select('pool_player_id, team_id, teams!inner(season_id)')
    .eq('teams.season_id', seasonId)
    .in('pool_player_id', poolPlayerIds)
    .order('id')
    .range(from, to),
  )

  if (error) throw error

  for (const row of assignedRows ?? []) {
    if (excludeTeamId && row.team_id === excludeTeamId) continue
    throw new Error('One or more selected players are already on another team this season')
  }

  return poolById
}

export async function fetchTeams(seasonId: string): Promise<Team[]> {
  const { data, error } = await fetchAllPages((from, to) => supabase
    .from('teams')
    .select('*')
    .eq('season_id', seasonId)
    .order('created_at')
    .order('id')
    .range(from, to),
  )

  if (error) throw error
  return data ?? []
}

export async function fetchPartnershipCounts(leagueId: string): Promise<Map<string, number>> {
  const { data: seasons, error: seasonsError } = await fetchAllPages((from, to) => supabase
    .from('seasons')
    .select('id')
    .eq('league_id', leagueId)
    .order('id')
    .range(from, to),
  )
  if (seasonsError) throw seasonsError
  const seasonIds = (seasons ?? []).map((season) => season.id)
  if (seasonIds.length === 0) return new Map()

  const { data, error } = await fetchAllPages((from, to) => supabase
    .from('players')
    .select('team_id, pool_player_id')
    .in('season_id', seasonIds)
    .order('team_id')
    .order('created_at')
    .order('id')
    .range(from, to),
  )
  if (error) throw error

  const playersByTeam = new Map<string, string[]>()
  for (const row of data ?? []) {
    const team = playersByTeam.get(row.team_id) ?? []
    team.push(row.pool_player_id)
    playersByTeam.set(row.team_id, team)
  }

  const counts = new Map<string, number>()
  for (const playerIds of playersByTeam.values()) {
    if (playerIds.length !== 2) continue
    const key = partnershipKey(playerIds[0]!, playerIds[1]!)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

export async function fetchTeamsWithPlayers(seasonId: string): Promise<TeamWithPlayers[]> {
  const { data, error } = await fetchAllPages((from, to) => supabase
    .from('teams')
    .select('*, players(*)')
    .eq('season_id', seasonId)
    .order('created_at')
    .order('id')
    .range(from, to),
  )

  if (error) throw error

  return (data ?? []).map((team) => ({
    ...team,
    players: [...(team.players ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at)),
  }))
}

export async function fetchMatches(
  seasonId: string,
  leagueId: string,
): Promise<MatchWithTeams[]> {
  const [matchesResult, ratingsResult] = await Promise.all([
    fetchAllPages((from, to) => supabase
      .from('matches')
      .select(MATCH_SELECT)
      .eq('season_id', seasonId)
      .order('result_recorded_at', { ascending: false, nullsFirst: true })
      .order('mixer_sequence_number', { ascending: true, nullsFirst: false })
      .order('duel_sequence_number', { ascending: true, nullsFirst: false })
      .order('id').range(from, to)),
    fetchAllPages((from, to) => supabase
      .from('league_players')
      .select('pool_player_id, rating, rating_deviation')
      .eq('league_id', leagueId)
      .order('pool_player_id').range(from, to)),
  ])

  if (matchesResult.error) throw matchesResult.error
  if (ratingsResult.error) throw ratingsResult.error

  const ratings = new Map(
    (ratingsResult.data ?? []).map((player) => [
      player.pool_player_id,
      { rating: player.rating, ratingDeviation: player.rating_deviation },
    ]),
  )
  const matches = (matchesResult.data ?? []) as MatchWithTeams[]

  return matches.map((match) => {
    if (match.mixer_sequence_number != null) {
      const roster = new Map([...(match.home_team.players ?? []), ...(match.away_team.players ?? [])]
        .map(player => [player.pool_player_id, player]))
      function side(team: MatchWithTeams['home_team'], ids: string[] | null) {
        const players = (ids ?? []).map(id => {
          const player = roster.get(id)
          if (!player) throw new Error('MIXER_INVALID_LINEUP')
          return { ...player, ...ratings.get(id) }
        })
        return { ...team, name: players.map(player => player.name).join(' + '), players }
      }
      const home = side(match.home_team, match.home_pool_player_ids)
      const away = side(match.away_team, match.away_pool_player_ids)
      const winner = match.winner_team_id === home.id ? home : match.winner_team_id === away.id ? away : null
      return { ...match, home_team: home, away_team: away, winner }
    }
    return {
      ...match,
      home_team: {
        ...match.home_team,
        players: match.home_team.players?.filter((player) => match.duel_sequence_number == null || match.home_pool_player_ids?.includes(player.pool_player_id)).sort((a, b) => (a.duel_rank ?? 0) - (b.duel_rank ?? 0)).map((player) => ({
          ...player,
          rating: ratings.get(player.pool_player_id)?.rating,
          ratingDeviation: ratings.get(player.pool_player_id)?.ratingDeviation,
        })),
      },
      away_team: {
        ...match.away_team,
        players: match.away_team.players?.filter((player) => match.duel_sequence_number == null || match.away_pool_player_ids?.includes(player.pool_player_id)).sort((a, b) => (a.duel_rank ?? 0) - (b.duel_rank ?? 0)).map((player) => ({
          ...player,
          rating: ratings.get(player.pool_player_id)?.rating,
          ratingDeviation: ratings.get(player.pool_player_id)?.ratingDeviation,
        })),
      },
    }
  })
}

export async function fetchSeasonRecap(
  seasonId: string,
  leagueId: string,
): Promise<SeasonRecap> {
  const { data: season, error: seasonError } = await supabase
    .from('seasons')
    .select('*')
    .eq('id', seasonId)
    .eq('league_id', leagueId)
    .single()
  if (seasonError) throw seasonError

  const [teams, matches, poolNames, historyResult] = await Promise.all([
    fetchTeamsWithPlayers(seasonId),
    fetchMatches(seasonId, leagueId),
    fetchAllPages((from, to) => supabase.from('player_pool').select('id, name').order('id').range(from, to)),
    fetchAllPages((from, to) => supabase
      .from('rating_history')
      .select('pool_player_id, match_id, rating, rating_deviation, sequence')
      .eq('league_id', leagueId)
      .order('sequence').order('id').range(from, to)),
  ])

  if (poolNames.error) throw poolNames.error
  if (historyResult.error) throw historyResult.error

  const nameById = new Map((poolNames.data ?? []).map((row) => [row.id, row.name]))

  const recap = computeSeasonRecap({
    season,
    teams,
    matches,
    ratingHistory: historyResult.data as RatingHistoryRow[],
    nameById,
  })
  // Preserve award selection, but never expose underlying skill deltas.
  if (usesRanked(leagueId)) {
    const rows = await fetchPlayerRankings(leagueId)
    for (const award of [recap.mvp, recap.mostImproved]) {
      if (!award) continue
      const state = rows.find(r => r.id === award.playerId)?.ranked
      const rated = matches.flatMap(m => {
        const point = state?.points[m.id]
        return point && (point.q !== state?.q || hasRank(state)) ? [point] : []
      })
      const change = Math.round(rated.reduce((sum,p) => sum+p.delta,0))
      award.detailParams.delta = rated.length ? (change > 0 ? '+' : '') + change + ' RP' : '—'
    }
  }
  return recap
}

export async function createSeasonMatches(seasonId: string): Promise<number> {
  const season = await supabase.from('seasons').select('format').eq('id', seasonId).single()
  if (season.error) throw season.error
  if (season.data.format === 'mixer') throw new Error('MIXER_PREVIEW_REQUIRED')
  if (season.data.format === 'team_duel') return generateLeagueDuelSeasonMatches(seasonId)
  const teams = await fetchTeams(seasonId)
  if (teams.length < 2) {
    throw new Error('Need at least 2 teams to create matches')
  }

  const rows = buildRoundRobinMatches(
    seasonId,
    teams.map((team) => team.id),
  )

  const { data, error } = await supabase.rpc('create_season_matches_atomic', {
    p_season_id: seasonId,
    p_matches: rows.map((row) => ({
      home_team_id: row.home_team_id,
      away_team_id: row.away_team_id,
      round_number: row.round_number,
    })),
  })
  if (error) throw error
  return data as number
}

export async function fetchMatchResultSnapshot(
  matchId: string,
): Promise<MatchResultSnapshot> {
  const { data, error } = await supabase
    .from('matches')
    .select('status, winner_team_id, home_score, away_score')
    .eq('id', matchId)
    .single()

  if (error) throw error
  return {
    status: data.status,
    winnerTeamId: data.winner_team_id,
    homeScore: data.home_score,
    awayScore: data.away_score,
  }
}

export async function recordResult(
  matchId: string,
  payload: {
    winnerTeamId: string
    homeScore?: number
    awayScore?: number
  },
  correction?: BetCorrection,
  reviewedLineup?: DuelMatchLineup,
): Promise<void> {
  const { data: match, error: matchError } = await supabase
    .from('matches')
    .select(
      'home_team_id, away_team_id, home_pool_player_ids, away_pool_player_ids, result_recorded_at, duel_sequence_number, seasons!inner(league_id)',
    )
    .eq('id', matchId)
    .single()
  if (matchError) throw matchError
  assertReviewedDuelLineup(match, reviewedLineup)
  const leagueId = joinedOne(match.seasons as { league_id: string } | { league_id: string }[])?.league_id
  if (!leagueId) throw new Error('Match league was not found')

  validateMatchResult({
    homeTeamId: match.home_team_id,
    awayTeamId: match.away_team_id,
    winnerTeamId: payload.winnerTeamId,
    homeScore: payload.homeScore,
    awayScore: payload.awayScore,
  })
  if (match.duel_sequence_number != null) validateTeamDuelScore(payload.homeScore!, payload.awayScore!)

  let homeIds = match.home_pool_player_ids ?? []
  let awayIds = match.away_pool_player_ids ?? []
  if (homeIds.length !== 2 || awayIds.length !== 2) {
    const current = await fetchTeamPoolPlayerIds(match.home_team_id, match.away_team_id)
    if (homeIds.length !== 2) homeIds = current.homeIds
    if (awayIds.length !== 2) awayIds = current.awayIds
  }

  const resultRecordedAt = match.result_recorded_at ?? new Date().toISOString()
  const pending: PendingRatingMatch = {
    matchId,
    mode: 'completed',
    winnerTeamId: payload.winnerTeamId,
    homeScore: payload.homeScore ?? null,
    awayScore: payload.awayScore ?? null,
    homePoolPlayerIds: homeIds,
    awayPoolPlayerIds: awayIds,
    resultRecordedAt,
  }
  await saveMatchAndRatingsAtomic(
    leagueId,
    {
      matchId,
      status: 'completed',
      winnerTeamId: payload.winnerTeamId,
      homeScore: payload.homeScore ?? null,
      awayScore: payload.awayScore ?? null,
      homePoolPlayerIds: homeIds,
      awayPoolPlayerIds: awayIds,
      resultRecordedAt,
    },
    pending,
    correction,
  )
}

export async function recordForfeit(
  matchId: string,
  forfeitTeamId: string,
  homeTeamId: string,
  awayTeamId: string,
  correction?: BetCorrection,
  reviewedLineup?: DuelMatchLineup,
): Promise<void> {
  const { data: match, error: matchError } = await supabase
    .from('matches')
    .select(
      'home_team_id, away_team_id, home_pool_player_ids, away_pool_player_ids, result_recorded_at, seasons!inner(league_id)',
    )
    .eq('id', matchId)
    .single()
  if (matchError) throw matchError
  assertReviewedDuelLineup(match, reviewedLineup)
  const leagueId = joinedOne(match.seasons as { league_id: string } | { league_id: string }[])?.league_id
  if (!leagueId) throw new Error('Match league was not found')

  if (match.home_team_id !== homeTeamId || match.away_team_id !== awayTeamId) {
    throw new Error('Match teams changed; refresh and try again')
  }
  validateForfeitTeam(forfeitTeamId, match.home_team_id, match.away_team_id)
  const winnerTeamId =
    forfeitTeamId === match.home_team_id ? match.away_team_id : match.home_team_id

  let homeIds = match.home_pool_player_ids ?? []
  let awayIds = match.away_pool_player_ids ?? []
  if (homeIds.length !== 2 || awayIds.length !== 2) {
    const current = await fetchTeamPoolPlayerIds(match.home_team_id, match.away_team_id)
    if (homeIds.length !== 2) homeIds = current.homeIds
    if (awayIds.length !== 2) awayIds = current.awayIds
  }

  const resultRecordedAt = match.result_recorded_at ?? new Date().toISOString()
  await saveMatchAndRatingsAtomic(
    leagueId,
    {
      matchId,
      status: 'forfeit',
      winnerTeamId,
      homeScore: null,
      awayScore: null,
      homePoolPlayerIds: homeIds,
      awayPoolPlayerIds: awayIds,
      resultRecordedAt,
    },
    { matchId, mode: 'exclude' },
    correction,
  )
}

export async function revertMatchToScheduled(matchId: string): Promise<void> {
  const { data: matchRow, error } = await supabase
    .from('matches')
    .select('home_pool_player_ids, away_pool_player_ids, mixer_sequence_number, duel_sequence_number, seasons!inner(league_id)')
    .eq('id', matchId)
    .single()
  if (error) throw error
  const leagueId = joinedOne(
    matchRow.seasons as { league_id: string } | { league_id: string }[],
  )?.league_id
  if (!leagueId) throw new Error('Match league was not found')

  await saveMatchAndRatingsAtomic(
    leagueId,
    {
      matchId,
      status: 'scheduled',
      winnerTeamId: null,
      homeScore: null,
      awayScore: null,
      homePoolPlayerIds: matchRow.duel_sequence_number != null || matchRow.mixer_sequence_number != null ? matchRow.home_pool_player_ids : null,
      awayPoolPlayerIds: matchRow.duel_sequence_number != null || matchRow.mixer_sequence_number != null ? matchRow.away_pool_player_ids : null,
      resultRecordedAt: null,
    },
    { matchId, mode: 'exclude' },
  )
}

export async function cancelMatch(matchId: string): Promise<void> {
  const { error } = await supabase.rpc('cancel_unplayed_match', { p_match_id: matchId })
  if (error) throw error
}

export async function setMatchLiveStatus(
  matchId: string,
  liveStatus: MatchLiveStatus,
): Promise<void> {
  const { error } = await supabase.rpc('set_match_live_status', {
    p_match_id: matchId,
    p_live_status: liveStatus,
  })
  if (error) throw error
}

export async function setPlayerPresence(playerId: string, isPresent: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_player_presence', {
    p_player_id: playerId,
    p_is_present: isPresent,
  })
  if (error) throw error
}

export async function setLiveCourtCount(seasonId: string, courtCount: number): Promise<void> {
  const { error } = await supabase.rpc('set_live_court_count', {
    p_season_id: seasonId,
    p_court_count: courtCount,
  })
  if (error) throw error
}

export async function saveTeamWithPlayers(
  seasonId: string,
  teamId: string,
  teamName: string,
  players: { id: string; poolPlayerId: string }[],
  color?: string,
): Promise<void> {
  if (players.length !== 2) {
    throw new Error('A team must have exactly 2 players')
  }

  await assertPoolPlayersAvailable(
    seasonId,
    players.map((player) => player.poolPlayerId),
    teamId,
  )

  const { error } = await supabase.rpc('save_selected_season_teams_atomic', {
    p_season_id: seasonId,
    p_teams: [{
      id: teamId,
      name: teamName.trim(),
      ...(color ? { color } : {}),
      poolPlayerIds: players.map((player) => player.poolPlayerId),
    }],
  })
  if (error) throw error
}

export async function createTeamWithPlayers(
  seasonId: string,
  payload: {
    name: string
    color: string
    poolPlayerIds: [string, string]
  },
): Promise<TeamWithPlayers> {
  await assertPoolPlayersAvailable(seasonId, payload.poolPlayerIds)

  const { data: teamIds, error } = await supabase.rpc('save_selected_season_teams_atomic', {
    p_season_id: seasonId,
    p_teams: [{
      name: payload.name.trim(),
      color: payload.color,
      poolPlayerIds: payload.poolPlayerIds,
    }],
  })
  if (error) throw error

  const teamId = (teamIds as string[] | null)?.[0]
  if (!teamId) throw new Error('Team was created but no ID was returned')

  const { data: team, error: fetchError } = await supabase
    .from('teams')
    .select('*, players(*)')
    .eq('id', teamId)
    .single()
  if (fetchError) throw fetchError
  return team as TeamWithPlayers
}

export async function createManyTeamsWithPlayers(
  seasonId: string,
  teams: {
    name: string
    color: string
    poolPlayerIds: [string, string]
  }[],
): Promise<number> {
  if (teams.length === 0) return 0

  const { data, error } = await supabase.rpc('save_selected_season_teams_atomic', {
    p_season_id: seasonId,
    p_teams: teams.map((team) => ({
      name: team.name.trim(),
      color: team.color,
      poolPlayerIds: team.poolPlayerIds,
    })),
  })
  if (error) throw error
  return (data as string[] | null)?.length ?? 0
}

/**
 * Delete all fixtures and teams for a season that has no recorded results yet.
 * Blocked once any completed or forfeit match exists.
 */
export async function deleteAllSeasonTeams(seasonId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_all_season_teams_atomic', {
    p_season_id: seasonId,
  })
  if (error) throw error
}

/** Delete one result-free team and all of its unplayed fixtures. */
export async function deleteSeasonTeam(seasonId: string, teamId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_season_team_atomic', {
    p_season_id: seasonId,
    p_team_id: teamId,
  })
  if (error) throw error
}
