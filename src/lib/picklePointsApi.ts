import { supabase } from './supabase'
import { fetchAllPages } from './pagination'
import { isPicklePrize } from './picklePoints'
import type { PickleContribution, PicklePreview, PicklePrizeAmounts, PickleRankingRow, PickleSettings, PodiumPrizes } from './picklePoints'
import type { Season } from '../types'

export async function fetchPickleSettings(leagueId: string, seasonId?: string): Promise<PickleSettings> {
  const { data, error } = await supabase.rpc('pickle_settings', { p_league_id: leagueId, p_season_id: seasonId ?? null })
  if (error) throw error
  return data as PickleSettings
}

export async function savePickleSettings(scope: 'league' | 'season', id: string, amounts: PicklePrizeAmounts | PodiumPrizes): Promise<void> {
  if ('firstPrize' in amounts) {
    if (scope !== 'season' || !Object.values(amounts).every(isPicklePrize)) throw new Error('Invalid podium prizes')
    const { error } = await supabase.from('pickle_season_settings').upsert({
      season_id: id, first_prize: amounts.firstPrize, second_prize: amounts.secondPrize, third_prize: amounts.thirdPrize,
    }, { onConflict: 'season_id' })
    if (error) throw error
    return
  }
  if (!isPicklePrize(amounts.matchPrize) || !isPicklePrize(amounts.championPrize)) throw new Error('Prizes must be multiples of 1,000, up to 1,000,000,000,000.')
  const { error } = await supabase.from(scope === 'league' ? 'pickle_league_settings' : 'pickle_season_settings').upsert({
    [scope === 'league' ? 'league_id' : 'season_id']: id,
    match_prize: amounts.matchPrize, champion_prize: amounts.championPrize,
    ...(scope === 'season' ? { configured: true } : {}),
  }, { onConflict: scope === 'league' ? 'league_id' : 'season_id' })
  if (error) throw error
}

export async function fetchPicklePreview(seasonId: string): Promise<PicklePreview> {
  const { data, error } = await supabase.rpc('pickle_season_preview', { p_season_id: seasonId })
  if (error) throw error
  return data as PicklePreview
}

export interface PickleArchiveResult { season: Season; receipt: PicklePreview | null }
export async function archiveWithPicklePoints(seasonId: string, fingerprint?: string): Promise<PickleArchiveResult> {
  const { data, error } = await supabase.rpc('archive_season_with_pickle_points', {
    p_season_id: seasonId, p_expected_preview: fingerprint ?? null,
  })
  if (error) throw error
  return data as PickleArchiveResult
}

export interface BettingHonorRecord {
  playerId: string
  consecutiveCount: number
  latestNetProfit: string
  latestSeasonId: string
  latestSeasonName: string
}

export async function fetchLeagueBettingHonor(leagueId: string): Promise<BettingHonorRecord | null> {
  const { data, error } = await supabase.rpc('pickle_betting_honors', { p_league_id: leagueId })
  if (error) throw error
  const rows = Array.isArray(data) ? data : data ? [data] : []
  const row = rows[0] as
    | {
        player_id?: string
        consecutive_count?: number
        latest_net_profit?: string
        latest_season_id?: string
        latest_season_name?: string
      }
    | undefined
  if (!row?.player_id || !row.consecutive_count || row.consecutive_count < 1) return null
  return {
    playerId: row.player_id,
    consecutiveCount: Number(row.consecutive_count),
    latestNetProfit: String(row.latest_net_profit ?? '0'),
    latestSeasonId: String(row.latest_season_id ?? ''),
    latestSeasonName: String(row.latest_season_name ?? ''),
  }
}

export async function fetchLeaguePickleLeaderboard(leagueId: string): Promise<PickleRankingRow[]> {
  const { data } = await fetchAllPages((from, to) => supabase.rpc('pickle_leaderboard', { p_league_id: leagueId })
    .order('rank').order('name').order('id').range(from, to))
  return data as PickleRankingRow[]
}

export async function fetchPickleContributions(leagueId: string, playerId: string): Promise<PickleContribution[]> {
  const { data } = await fetchAllPages((from, to) => supabase.rpc('pickle_contributions', { p_league_id: leagueId, p_player_id: playerId })
    .order('awarded_at', { ascending: false }).order('season_id').range(from, to))
  return data as PickleContribution[]
}

export interface PicklePayoutWallet { balance: string; reserved: string; available: string }
export interface PicklePayoutReceipt { id: string; amount: string; balanceAfter: string; createdAt: string }
export type PicklePayoutStatusFilter = 'all' | 'active' | 'undone'
export interface PicklePayoutCursor { createdAt: string; id: string }
export interface PicklePayoutReversal {
  id: string
  reason: string | null
  adminId: string
  adminName: string
  balanceAfter: string
  createdAt: string
}
export interface PicklePayoutHistoryItem {
  id: string
  playerId: string
  playerName: string
  playerStatus: string
  amount: string
  balanceBefore: string
  balanceAfter: string
  reason: string | null
  adminId: string
  adminName: string
  createdAt: string
  reversal: PicklePayoutReversal | null
}
export interface PicklePayoutHistorySummary {
  netPaidOut: string
  activeCount: number
  undoneCount: number
}
export interface PicklePayoutHistoryPage {
  summary: PicklePayoutHistorySummary
  items: PicklePayoutHistoryItem[]
  hasMore: boolean
  nextCursor: PicklePayoutCursor | null
}
export interface PicklePayoutUndoReceipt {
  id: string
  payoutId: string
  playerId: string
  amount: string
  balanceAfter: string
  reason: string | null
  createdAt: string
}

export async function fetchPicklePayoutWallet(leagueId: string, playerId: string): Promise<PicklePayoutWallet> {
  const { data, error } = await supabase.rpc('pickle_payout_wallet', { p_league_id: leagueId, p_player_id: playerId })
  if (error) throw error
  return data as PicklePayoutWallet
}

export async function recordPicklePayout(
  leagueId: string, playerId: string, amount: string, reason: string | null, requestId: string,
): Promise<PicklePayoutReceipt> {
  const { data, error } = await supabase.rpc('record_pickle_payout', {
    p_league_id: leagueId, p_player_id: playerId, p_amount: amount, p_reason: reason, p_request_id: requestId,
  })
  if (error) throw error
  return data as PicklePayoutReceipt
}

export async function fetchPicklePayoutHistory(
  leagueId: string,
  options: {
    playerId?: string | null
    status?: PicklePayoutStatusFilter
    limit?: number
    cursor?: PicklePayoutCursor | null
  } = {},
): Promise<PicklePayoutHistoryPage> {
  const { data, error } = await supabase.rpc('pickle_payout_history', {
    p_league_id: leagueId,
    p_player_id: options.playerId ?? null,
    p_status: options.status ?? 'all',
    p_limit: options.limit ?? 25,
    p_before_created_at: options.cursor?.createdAt ?? null,
    p_before_id: options.cursor?.id ?? null,
  })
  if (error) throw error
  return data as PicklePayoutHistoryPage
}

export async function undoPicklePayout(
  leagueId: string, payoutId: string, reason: string | null, requestId: string,
): Promise<PicklePayoutUndoReceipt> {
  const { data, error } = await supabase.rpc('undo_pickle_payout', {
    p_league_id: leagueId, p_payout_id: payoutId, p_reason: reason, p_request_id: requestId,
  })
  if (error) throw error
  return data as PicklePayoutUndoReceipt
}
