import type { CSSProperties } from 'react'
import { PLACEMENTS, rankedSeasonMatches, type Period } from './ranked'
import { PROVISIONAL_MATCH_COUNT } from './ratings'
import { toDoublesMatchPlayers, type FinishedMatchForRatings } from './ratingReplay'
import type { PlayerRankingRow } from '../types'

export type HonorStage = 1 | 2 | 3 | 4 | 5

export type PodiumHonor =
  | { kind: 'top1'; count: number; stage: HonorStage }
  | { kind: 'top2'; stage?: HonorStage; count?: number }
  | { kind: 'top3'; stage?: HonorStage; count?: number }

export interface StreakHonor {
  count: number
  stage: HonorStage
}

export interface BettingHonor {
  count: number
  stage: HonorStage
  latestNetProfit: string
  latestSeasonName: string
}

export interface GiantSlayerHonor {
  kills: number
  top1Kills: number
  stage: HonorStage
}

export interface GiantSlayerStat {
  kills: number
  top1Kills: number
  lastKillIndex: number
}

export interface FrostbiteHonor {
  shutdowns: number
  maxStreakSnapped: number
  stage: HonorStage
}

export interface FrostbiteStat {
  shutdowns: number
  maxStreakSnapped: number
  lastShutdownIndex: number
}

export interface PlayerHonorEntry {
  podium: PodiumHonor | null
  streak: StreakHonor | null
  betting?: BettingHonor | null
  giantSlayer?: GiantSlayerHonor | null
  frostbite?: FrostbiteHonor | null
}

export function visibleBettingHonor(entry?: PlayerHonorEntry): BettingHonor | null {
  if (!entry || entry.podium || entry.giantSlayer || entry.frostbite) return null
  return entry.betting ?? null
}

export interface RankingHonors {
  byPlayerId: Record<string, PlayerHonorEntry>
  executioner?: { playerId: string; count: number; stage: HonorStage }
  top1: { playerId: string; count: number; stage: HonorStage } | null
  top2: { playerId: string } | null
  top3: { playerId: string } | null
  streak: { playerId: string; count: number; stage: HonorStage } | null
  betting?: ({ playerId: string } & BettingHonor) | null
  giantSlayer?: ({ playerId: string } & GiantSlayerHonor) | null
  frostbite?: ({ playerId: string } & FrostbiteHonor) | null
}

export const EMPTY_RANKING_HONORS: RankingHonors = {
  byPlayerId: {},
  top1: null,
  top2: null,
  top3: null,
  streak: null,
  betting: null,
  giantSlayer: null,
  frostbite: null,
}

export const MIN_WIN_STREAK = 3
export const MIN_PODIUM_FINISHES = 1
export const MIN_CONSECUTIVE_BET_WINS = 1
export const MIN_GIANT_SLAYER_KILLS = 2
export const MIN_FROSTBITE_SHUTDOWNS = 1

export type HonorFrameLevel = 'supreme' | 'royal' | 'quiet'

export interface ExclusiveHonorTheme {
  frameLevel: HonorFrameLevel
  trimColor: string
  trimAccent: string
  rankTint: string
  deltaTint: string
  gleamDur: string
  padYClass: string
  crestSizeClass: string
  rankTextClass: string
  nameTextClass: string
  crestClass: string
  crestStyle: CSSProperties
  fallbackBg: string
}

const STORM_CREST_VARS: Record<HonorStage, CSSProperties> = {
  1: { '--r1': '7px', '--r2': '13px', '--a1': '0.48', '--a2': '0.68', '--dur': '2.6s' } as CSSProperties,
  2: { '--r1': '9px', '--r2': '16px', '--a1': '0.58', '--a2': '0.76', '--dur': '2.3s' } as CSSProperties,
  3: { '--r1': '11px', '--r2': '18px', '--a1': '0.68', '--a2': '0.84', '--dur': '2.0s' } as CSSProperties,
  4: { '--r1': '12px', '--r2': '21px', '--a1': '0.78', '--a2': '0.92', '--dur': '1.7s' } as CSSProperties,
  5: { '--r1': '14px', '--r2': '24px', '--a1': '0.88', '--a2': '1.0', '--dur': '1.4s' } as CSSProperties,
}

const STREAK_CREST_VARS: Record<HonorStage, CSSProperties> = {
  1: { '--r1': '4px', '--r2': '7px', '--a1': '0.28', '--a2': '0.45', '--dur': '2.6s' } as CSSProperties,
  2: { '--r1': '6px', '--r2': '10px', '--a1': '0.40', '--a2': '0.62', '--dur': '2.2s' } as CSSProperties,
  3: { '--r1': '8px', '--r2': '14px', '--a1': '0.55', '--a2': '0.78', '--dur': '1.8s' } as CSSProperties,
  4: { '--r1': '10px', '--r2': '17px', '--a1': '0.68', '--a2': '0.92', '--dur': '1.4s' } as CSSProperties,
  5: { '--r1': '12px', '--r2': '21px', '--a1': '0.80', '--a2': '1.0', '--dur': '1.05s' } as CSSProperties,
}

const JADE_CREST_VARS: Record<HonorStage, CSSProperties> = {
  1: { '--r1': '5px', '--r2': '9px', '--a1': '0.36', '--a2': '0.56', '--dur': '3.0s' } as CSSProperties,
  2: { '--r1': '7px', '--r2': '12px', '--a1': '0.48', '--a2': '0.70', '--dur': '2.5s' } as CSSProperties,
  3: { '--r1': '9px', '--r2': '15px', '--a1': '0.60', '--a2': '0.82', '--dur': '2.1s' } as CSSProperties,
  4: { '--r1': '11px', '--r2': '18px', '--a1': '0.74', '--a2': '0.94', '--dur': '1.7s' } as CSSProperties,
  5: { '--r1': '13px', '--r2': '22px', '--a1': '0.86', '--a2': '1.0', '--dur': '1.35s' } as CSSProperties,
}

const REAPER_CREST_VARS: Record<HonorStage, CSSProperties> = {
  1: { '--r1': '5px', '--r2': '9px', '--a1': '0.28', '--a2': '0.46', '--dur': '3.4s' } as CSSProperties,
  2: { '--r1': '7px', '--r2': '12px', '--a1': '0.40', '--a2': '0.62', '--dur': '2.9s' } as CSSProperties,
  3: { '--r1': '9px', '--r2': '15px', '--a1': '0.54', '--a2': '0.78', '--dur': '2.4s' } as CSSProperties,
  4: { '--r1': '11px', '--r2': '19px', '--a1': '0.68', '--a2': '0.92', '--dur': '1.9s' } as CSSProperties,
  5: { '--r1': '13px', '--r2': '23px', '--a1': '0.82', '--a2': '1.0', '--dur': '1.5s' } as CSSProperties,
}

const FROST_CREST_VARS: Record<HonorStage, CSSProperties> = {
  1: { '--r1': '5px', '--r2': '10px', '--a1': '0.35', '--a2': '0.55', '--dur': '3.0s' } as CSSProperties,
  2: { '--r1': '7px', '--r2': '13px', '--a1': '0.48', '--a2': '0.70', '--dur': '2.5s' } as CSSProperties,
  3: { '--r1': '9px', '--r2': '16px', '--a1': '0.60', '--a2': '0.82', '--dur': '2.1s' } as CSSProperties,
  4: { '--r1': '11px', '--r2': '20px', '--a1': '0.74', '--a2': '0.94', '--dur': '1.7s' } as CSSProperties,
  5: { '--r1': '13px', '--r2': '24px', '--a1': '0.86', '--a2': '1.0', '--dur': '1.35s' } as CSSProperties,
}

export function getExclusiveHonorTheme(entry: PlayerHonorEntry): ExclusiveHonorTheme {
  const { podium, streak, betting, giantSlayer, frostbite } = entry

  if (podium?.kind === 'top1') {
    const s = podium.stage
    return {
      frameLevel: 'supreme',
      trimColor: s >= 4 ? '#edae62' : '#ad763b',
      trimAccent: s >= 4 ? '#fff2d5' : '#f6dbaa',
      rankTint: '#ffffff',
      deltaTint: '#f6dbaa',
      gleamDur: s >= 4 ? '2.6s' : '3.6s',
      padYClass: 'py-3.5',
      crestSizeClass: 'w-12 min-[420px]:w-15',
      rankTextClass: 'text-base font-black',
      nameTextClass: 'text-[15px] font-extrabold tracking-tight text-white',
      crestClass: 'honor-crest-storm',
      crestStyle: STORM_CREST_VARS[s],
      fallbackBg: streak
        ? 'radial-gradient(ellipse at 18% 40%, rgba(222, 155, 58, 0.38), transparent 58%), radial-gradient(ellipse at 24% 92%, rgba(234, 88, 12, 0.36), transparent 55%), linear-gradient(112deg, #201409, #090814 78%)'
        : 'radial-gradient(ellipse at 18% 50%, rgba(222, 155, 58, 0.36), transparent 60%), linear-gradient(112deg, #201409, #090814 78%)',
    }
  }

  if (podium?.kind === 'top2') {
    return {
      frameLevel: 'royal',
      trimColor: '#cb6857',
      trimAccent: '#f5baaa',
      rankTint: '#f3bcad',
      deltaTint: '#d4b678',
      gleamDur: '4.8s',
      padYClass: 'py-2.5',
      crestSizeClass: 'w-11 min-[420px]:w-14',
      rankTextClass: 'text-sm font-bold',
      nameTextClass: 'font-bold tracking-tight text-[#f2ead8]',
      crestClass: streak ? 'honor-crest-fire' : 'honor-crest-gold',
      crestStyle: streak ? STREAK_CREST_VARS[streak.stage] : {},
      fallbackBg: streak
        ? 'radial-gradient(ellipse at 18% 45%, rgba(189, 65, 46, 0.28), transparent 55%), radial-gradient(ellipse at 22% 92%, rgba(220, 72, 18, 0.34), transparent 56%), linear-gradient(112deg, #141219, #090b10 78%)'
        : 'radial-gradient(ellipse at 18% 50%, rgba(189, 65, 46, 0.24), transparent 56%), linear-gradient(112deg, #121218, #0a0b10 78%)',
    }
  }

  if (podium?.kind === 'top3') {
    if (streak) {
      const s = streak.stage
      return {
        frameLevel: 'royal',
        trimColor: '#7ca5c4',
        trimAccent: '#f3d7b0',
        rankTint: '#cde2f2',
        deltaTint: '#f5b064',
        gleamDur: s >= 4 ? '3.2s' : '4.4s',
        padYClass: 'py-2.5',
        crestSizeClass: 'w-11 min-[420px]:w-13',
        rankTextClass: 'text-sm font-bold',
        nameTextClass: 'font-bold tracking-tight text-[#eaf1f7]',
        crestClass: 'honor-crest-fire',
        crestStyle: STREAK_CREST_VARS[s],
        fallbackBg:
          'radial-gradient(ellipse at 18% 40%, rgba(108, 156, 196, 0.24), transparent 55%), radial-gradient(ellipse at 22% 92%, rgba(220, 72, 18, 0.32), transparent 55%), linear-gradient(112deg, #101620, #0b0d12 78%)',
      }
    }
    return {
      frameLevel: 'quiet',
      trimColor: '#6d94b2',
      trimAccent: '#b8d4e8',
      rankTint: '#b8d4e8',
      deltaTint: '#9ac0d8',
      gleamDur: '6s',
      padYClass: 'py-2',
      crestSizeClass: 'w-10 min-[420px]:w-12',
      rankTextClass: 'text-sm font-semibold',
      nameTextClass: 'font-semibold tracking-tight text-[#e2eaf2]',
      crestClass: 'honor-crest-silver',
      crestStyle: {},
      fallbackBg:
        'radial-gradient(ellipse at 16% 50%, rgba(108, 152, 188, 0.22), transparent 46%), linear-gradient(112deg, #11161f, #0d1016 78%)',
    }
  }

  // Giant Slayer (Grim Reaper — Cold Monochrome Ash & Razor Blood-Crimson)
  if (giantSlayer) {
    const s = giantSlayer.stage
    return {
      frameLevel: s >= 4 ? 'supreme' : 'royal',
      trimColor: s >= 4 ? '#dc2626' : s >= 2 ? '#b91c1c' : '#94a3b8',
      trimAccent: s >= 5 ? '#ffffff' : s >= 4 ? '#fecaca' : s >= 3 ? '#fca5a5' : '#cbd5e1',
      rankTint: s >= 5 ? '#ffffff' : s >= 3 ? '#fca5a5' : '#cbd5e1',
      deltaTint: s >= 4 ? '#fecaca' : s >= 3 ? '#fca5a5' : '#cbd5e1',
      gleamDur: s >= 5 ? '2.7s' : s >= 4 ? '3.3s' : s >= 3 ? '3.9s' : s >= 2 ? '4.6s' : '5.4s',
      padYClass: 'py-3.5',
      crestSizeClass: s >= 4 ? 'w-12 min-[420px]:w-15' : 'w-11 min-[420px]:w-14',
      rankTextClass: s >= 4 ? 'text-base font-black' : 'text-sm font-bold',
      nameTextClass:
        s >= 4
          ? 'text-[15px] font-extrabold tracking-tight text-white'
          : 'font-bold tracking-tight text-[#f1f5f9]',
      crestClass: 'honor-crest-reaper',
      crestStyle: REAPER_CREST_VARS[s],
      fallbackBg:
        s >= 3
          ? 'radial-gradient(ellipse at 74% 48%, rgba(148, 163, 184, 0.24), transparent 52%), radial-gradient(ellipse at 78% 24%, rgba(220, 38, 38, 0.22), transparent 46%), linear-gradient(110deg, #0b0c10, #16181e 65%, #0a0b0e 100%)'
          : 'radial-gradient(ellipse at 72% 50%, rgba(148, 163, 184, 0.16), transparent 54%), linear-gradient(110deg, #0a0b0e, #121419 72%, #090a0d 100%)',
    }
  }

  // Frostbite (Lich King — Deep Northrend Navy, Electric Glacial Cyan & Frosted Ice-White)
  if (frostbite) {
    const s = frostbite.stage
    return {
      frameLevel: s >= 4 ? 'supreme' : 'royal',
      trimColor: s >= 4 ? '#38bdf8' : s >= 2 ? '#0ea5e9' : '#0284c7',
      trimAccent: s >= 5 ? '#ffffff' : s >= 4 ? '#e0f2fe' : s >= 3 ? '#bae6fd' : '#7dd3fc',
      rankTint: s >= 5 ? '#ffffff' : s >= 3 ? '#e0f2fe' : '#bae6fd',
      deltaTint: s >= 4 ? '#e0f2fe' : '#7dd3fc',
      gleamDur: s >= 5 ? '2.6s' : s >= 4 ? '3.2s' : s >= 3 ? '3.8s' : s >= 2 ? '4.5s' : '5.2s',
      padYClass: s >= 4 ? 'py-3.5' : 'py-2.5',
      crestSizeClass: s >= 4 ? 'w-12 min-[420px]:w-15' : 'w-11 min-[420px]:w-14',
      rankTextClass: s >= 4 ? 'text-base font-black' : 'text-sm font-bold',
      nameTextClass:
        s >= 4
          ? 'text-[15px] font-extrabold tracking-tight text-white'
          : 'font-bold tracking-tight text-[#e0f2fe]',
      crestClass: 'honor-crest-frost',
      crestStyle: FROST_CREST_VARS[s],
      fallbackBg:
        s >= 3
          ? 'radial-gradient(ellipse at 74% 48%, rgba(56, 189, 248, 0.30), transparent 54%), radial-gradient(ellipse at 22% 55%, rgba(14, 165, 233, 0.24), transparent 58%), linear-gradient(112deg, #061322, #090e1a 74%)'
          : 'radial-gradient(ellipse at 72% 50%, rgba(14, 165, 233, 0.22), transparent 54%), linear-gradient(112deg, #06101c, #090d16 74%)',
    }
  }

  // Bet King supplies the portrait and trim. On Fire is a separate layer.
  if (betting) {
    const s = betting.stage
    return {
      frameLevel: s >= 4 ? 'supreme' : 'royal',
      trimColor: s >= 4 ? '#34d399' : s >= 2 ? '#10b981' : '#059669',
      trimAccent: s >= 3 ? '#fde047' : '#a7f3d0',
      rankTint: s >= 4 ? '#fef9c3' : s >= 3 ? '#fde047' : '#6ee7b7',
      deltaTint: s >= 3 ? '#fde047' : '#6ee7b7',
      gleamDur: s >= 5 ? '2.5s' : s >= 4 ? '3.1s' : s >= 3 ? '3.8s' : s >= 2 ? '4.6s' : '5.6s',
      padYClass: s >= 4 ? 'py-3.5' : 'py-2.5',
      crestSizeClass: s >= 4 ? 'w-12 min-[420px]:w-15' : 'w-11 min-[420px]:w-14',
      rankTextClass: s >= 4 ? 'text-base font-black' : 'text-sm font-bold',
      nameTextClass: s >= 4 ? 'text-[15px] font-extrabold tracking-tight text-white' : 'font-bold tracking-tight text-[#ecfdf5]',
      crestClass: 'honor-crest-jade',
      crestStyle: JADE_CREST_VARS[s],
      fallbackBg:
        s >= 3
          ? 'radial-gradient(ellipse at 18% 45%, rgba(16, 185, 129, 0.36), transparent 58%), radial-gradient(ellipse at 72% 85%, rgba(234, 179, 8, 0.24), transparent 56%), linear-gradient(112deg, #071c18, #070c0e 78%)'
          : 'radial-gradient(ellipse at 18% 50%, rgba(16, 185, 129, 0.28), transparent 56%), linear-gradient(112deg, #071916, #070c0d 78%)',
    }
  }

  // Standalone Win Streak (Fire)
  const s = streak?.stage ?? 1
  return {
    frameLevel: 'royal',
    trimColor: s >= 4 ? '#c85a1e' : s >= 2 ? '#985826' : '#704524',
    trimAccent: s >= 5 ? '#ffdf9e' : s >= 4 ? '#f59e42' : s >= 2 ? '#d99a54' : '#b87d44',
    rankTint: '#f5d0a9',
    deltaTint: '#f5b064',
    gleamDur: s >= 4 ? '3.0s' : s >= 2 ? '4.2s' : '5.4s',
    padYClass: 'py-2.5',
    crestSizeClass: 'w-11 min-[420px]:w-14',
    rankTextClass: 'text-sm font-bold',
    nameTextClass: 'font-bold tracking-tight text-[#f4ecdc]',
    crestClass: 'honor-crest-fire',
    crestStyle: STREAK_CREST_VARS[s],
    fallbackBg:
      s >= 4
        ? 'radial-gradient(ellipse at 18% 85%, rgba(220, 62, 18, 0.42), transparent 62%), linear-gradient(110deg, #1b0b0c, #0a090d 78%)'
        : 'radial-gradient(ellipse at 18% 85%, rgba(180, 74, 18, 0.30), transparent 58%), linear-gradient(110deg, #160e10, #0a090d 78%)',
  }
}

export function podiumStageForCount(count: number): HonorStage | null {
  if (count < MIN_PODIUM_FINISHES) return null
  return Math.min(5, Math.floor(count)) as HonorStage
}

export function streakStageForCount(count: number): HonorStage | null {
  if (count < MIN_WIN_STREAK) return null
  return Math.min(5, Math.floor(count) - (MIN_WIN_STREAK - 1)) as HonorStage
}

export function bettingStageForCount(count: number): HonorStage | null {
  if (count < MIN_CONSECUTIVE_BET_WINS) return null
  return Math.min(5, Math.floor(count)) as HonorStage
}

/**
 * Maps Giant Slayer Top-3 kills to progressive tiers:
 * 2-3 -> 1, 4-5 -> 2, 6-7 -> 3, 8-9 -> 4, 10+ -> 5.
 */
export function giantSlayerStageForCount(kills: number): HonorStage | null {
  if (kills < MIN_GIANT_SLAYER_KILLS) return null
  return Math.min(5, Math.floor(kills / 2)) as HonorStage
}

/** Maps Frostbite >=3W streak shutdowns to progressive tiers: 1..5+ -> I..V. */
export function frostbiteStageForCount(shutdowns: number): HonorStage | null {
  if (shutdowns < MIN_FROSTBITE_SHUTDOWNS) return null
  return Math.min(5, Math.floor(shutdowns)) as HonorStage
}

/** Counts tournaments when the player finished at the given rank or higher. */
export function countPodiumFinishes(
  tournaments: readonly (readonly string[])[],
  playerId: string,
  position: 0 | 1 | 2,
): number {
  return tournaments.reduce((count, podium) => {
    const place = podium.indexOf(playerId)
    return place >= 0 && place <= position ? count + 1 : count
  }, 0)
}

export interface TournamentHistoryRow {
  pool_player_id: string
  match_id: string | null
  rating: number
  sequence: number
}

export interface TournamentPodiumSnapshot {
  seasonId: string
  topIds: string[]
}

export interface CompletedSeasonMatches {
  seasonId: string
  matchIds: string[]
}

/**
 * Computes podium positions by RP at the end of completed tournaments
 * inside Ranked seasons, counting only players who completed placements (>= 5 games).
 */
export function computeRankedTournamentPodiums({
  rows,
  completedSeasonMatchesOldestFirst,
  rankedSeason,
}: {
  rows: readonly PlayerRankingRow[]
  completedSeasonMatchesOldestFirst: readonly CompletedSeasonMatches[]
  rankedSeason: number
}): string[][] {
  const countsByQuarter = new Map<number, Map<string, number>>()
  const rpByQuarter = new Map<number, Map<string, number>>()
  const nameById = new Map(rows.map((row) => [row.id, row.name]))
  const podiums: string[][] = []

  for (const season of completedSeasonMatchesOldestFirst) {
    let seasonQuarter: number | null = null
    for (const matchId of season.matchIds) {
      for (const row of rows) {
        const point = row.ranked?.points[matchId]
        if (!point) continue
        seasonQuarter = point.q
        let qCounts = countsByQuarter.get(point.q)
        if (!qCounts) {
          qCounts = new Map()
          countsByQuarter.set(point.q, qCounts)
        }
        let qRp = rpByQuarter.get(point.q)
        if (!qRp) {
          qRp = new Map()
          rpByQuarter.set(point.q, qRp)
        }
        qCounts.set(row.id, (qCounts.get(row.id) ?? 0) + 1)
        qRp.set(row.id, point.rp)
      }
    }

    if (seasonQuarter !== rankedSeason) continue
    const qCounts = countsByQuarter.get(seasonQuarter)!
    const qRp = rpByQuarter.get(seasonQuarter)!
    const placed = [...qCounts.entries()]
      .filter(([, count]) => count >= PLACEMENTS)
      .map(([id]) => id)

    if (placed.length === 0) {
      podiums.push([])
      continue
    }

    placed.sort((a, b) => {
      const diff = (qRp.get(b) ?? 0) - (qRp.get(a) ?? 0)
      if (diff !== 0) return diff
      return (nameById.get(a) ?? a).localeCompare(nameById.get(b) ?? b)
    })
    podiums.push(placed.slice(0, 3))
  }

  return podiums
}

/** Computes end-of-tournament podiums by TrueSkill rating for standard leagues. */
export function computeTournamentPodiumSnapshots({
  completedSeasonIdsOldestFirst,
  matchSeasonById,
  ratingHistoryChronological,
  playerNamesById,
}: {
  completedSeasonIdsOldestFirst: readonly string[]
  matchSeasonById: ReadonlyMap<string, string>
  ratingHistoryChronological: readonly TournamentHistoryRow[]
  playerNamesById: ReadonlyMap<string, string>
}): TournamentPodiumSnapshot[] {
  if (completedSeasonIdsOldestFirst.length === 0) return []

  const lastIndexBySeason = new Map<string, number>()
  for (let i = 0; i < ratingHistoryChronological.length; i++) {
    const row = ratingHistoryChronological[i]!
    if (!row.match_id) continue
    const seasonId = matchSeasonById.get(row.match_id)
    if (seasonId) lastIndexBySeason.set(seasonId, i)
  }

  const seasonOrder = new Map(completedSeasonIdsOldestFirst.map((id, idx) => [id, idx]))
  const snapshotSeasonsAtIndex = new Map<number, string[]>()
  for (const seasonId of completedSeasonIdsOldestFirst) {
    const lastIdx = lastIndexBySeason.get(seasonId)
    if (lastIdx === undefined) continue
    const list = snapshotSeasonsAtIndex.get(lastIdx) ?? []
    list.push(seasonId)
    snapshotSeasonsAtIndex.set(lastIdx, list)
  }

  const ratings = new Map<string, number>()
  const counts = new Map<string, number>()
  const snapshots: TournamentPodiumSnapshot[] = []

  const pickTop3 = (): string[] => {
    const qualified = [...ratings.keys()].filter(
      (id) => (counts.get(id) ?? 0) >= PROVISIONAL_MATCH_COUNT,
    )
    if (qualified.length === 0) return []
    qualified.sort((a, b) => {
      const diff = (ratings.get(b) ?? 0) - (ratings.get(a) ?? 0)
      if (diff !== 0) return diff
      return (playerNamesById.get(a) ?? a).localeCompare(playerNamesById.get(b) ?? b)
    })
    return qualified.slice(0, 3)
  }

  for (let i = 0; i < ratingHistoryChronological.length; i++) {
    const row = ratingHistoryChronological[i]!
    ratings.set(row.pool_player_id, row.rating)
    if (row.match_id !== null) {
      counts.set(row.pool_player_id, (counts.get(row.pool_player_id) ?? 0) + 1)
    }
    const finishedHere = snapshotSeasonsAtIndex.get(i)
    if (finishedHere) {
      const topIds = pickTop3()
      for (const seasonId of finishedHere) {
        snapshots.push({ seasonId, topIds })
      }
    }
  }

  snapshots.sort((a, b) => (seasonOrder.get(a.seasonId) ?? 0) - (seasonOrder.get(b.seasonId) ?? 0))
  return snapshots
}

/** Each completed 11–0 doubles win in the honor's season counts for both winners. */
export function countExecutionerWins(
  completedMatches: readonly FinishedMatchForRatings[],
  season: string | Period | null,
): Map<string, number> {
  const counts = new Map<string, number>()
  if (season === null) return counts
  const matches = typeof season === 'string'
    ? completedMatches.filter(match => match.season_id === season)
    : rankedSeasonMatches(completedMatches, season).map(({ match }) => match)
  for (const match of matches) {
    const homeWon = match.winner_team_id === match.home_team_id
    const winningScore = homeWon ? match.home_score : match.away_score
    const losingScore = homeWon ? match.away_score : match.home_score
    if (winningScore !== 11 || losingScore !== 0) continue
    const pair = toDoublesMatchPlayers(match)
    if (!pair) continue
    for (const id of new Set(pair.winnerPoolIds)) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return counts
}

/**
 * Computes each player's current active consecutive win streak from completed matches
 * ordered chronologically (oldest -> newest). Any loss resets the streak to 0.
 */
export function computeActiveWinStreaks(
  completedMatchesChronological: readonly FinishedMatchForRatings[],
): Map<string, number> {
  const streaks = new Map<string, number>()
  for (const match of completedMatchesChronological) {
    const pair = toDoublesMatchPlayers(match)
    if (!pair) continue
    for (const id of pair.winnerPoolIds) {
      streaks.set(id, (streaks.get(id) ?? 0) + 1)
    }
    for (const id of pair.loserPoolIds) {
      streaks.set(id, 0)
    }
  }
  return streaks
}

/**
 * Builds a map of `seasonId -> pre-tournament Top 3 player IDs` for the active Ranked Season.
 *
 * - Tournament #1 of a Ranked Season has an empty Top 3 (nobody has completed placements yet),
 *   so no Giant Kills can be earned during Tournament #1.
 * - After each completed tournament ends, players who reached >= PLACEMENTS (5) games in
 *   `currentQuarter` lock their official RP; the top 3 active placed players become the Giants
 *   entering the next tournament (whether live or completed).
 */
export function computeRankedPreTournamentTop3({
  rows,
  completedMatchesChronological,
  completedSeasonIds,
  currentQuarter,
}: {
  rows: readonly PlayerRankingRow[]
  completedMatchesChronological: readonly FinishedMatchForRatings[]
  completedSeasonIds: ReadonlySet<string>
  currentQuarter: number
}): Map<string, string[]> {
  const result = new Map<string, string[]>()
  const nameById = new Map(rows.map((row) => [row.id, row.name]))
  const activeIdSet = new Set(rows.filter((row) => row.status === 'active').map((row) => row.id))

  // Group matches belonging to `currentQuarter` by tournament (season_id) in chronological order.
  const seasonOrder: string[] = []
  const matchesBySeason = new Map<string, FinishedMatchForRatings[]>()
  for (const match of completedMatchesChronological) {
    let inQuarter = false
    for (const row of rows) {
      if (row.ranked?.points[match.id]?.q === currentQuarter) {
        inQuarter = true
        break
      }
    }
    if (!inQuarter) continue
    let list = matchesBySeason.get(match.season_id)
    if (!list) {
      list = []
      matchesBySeason.set(match.season_id, list)
      seasonOrder.push(match.season_id)
    }
    list.push(match)
  }

  const gamesInQuarter = new Map<string, number>()
  const liveRp = new Map<string, number>()
  const officialRp = new Map<string, number>()
  let currentTop3: string[] = []

  for (const seasonId of seasonOrder) {
    result.set(seasonId, currentTop3)
    const participants = new Set<string>()
    for (const match of matchesBySeason.get(seasonId) ?? []) {
      for (const row of rows) {
        const point = row.ranked?.points[match.id]
        if (!point || point.q !== currentQuarter) continue
        participants.add(row.id)
        gamesInQuarter.set(row.id, (gamesInQuarter.get(row.id) ?? 0) + 1)
        liveRp.set(row.id, point.rp)
      }
    }

    if (completedSeasonIds.has(seasonId)) {
      for (const id of participants) {
        if ((gamesInQuarter.get(id) ?? 0) < PLACEMENTS) continue
        const rp = liveRp.get(id)
        if (rp !== undefined) officialRp.set(id, rp)
      }
      const placedActive = [...officialRp.keys()].filter((id) => activeIdSet.has(id))
      placedActive.sort((a, b) => {
        const diff = (officialRp.get(b) ?? 0) - (officialRp.get(a) ?? 0)
        if (diff !== 0) return diff
        return (nameById.get(a) ?? a).localeCompare(nameById.get(b) ?? b)
      })
      currentTop3 = placedActive.slice(0, 3)
    }
  }

  return result
}

/**
 * Builds a map of `seasonId -> pre-tournament Top 3 player IDs` for standard (non-Ranked)
 * leagues from completed tournament podium snapshots. Tournament #1 always gets an empty list.
 */
export function buildRatingPreTournamentTop3({
  completedMatchesChronological,
  tournamentPodiumSnapshots,
}: {
  completedMatchesChronological: readonly FinishedMatchForRatings[]
  tournamentPodiumSnapshots: readonly TournamentPodiumSnapshot[]
}): Map<string, string[]> {
  const result = new Map<string, string[]>()
  const snapshotBySeason = new Map(
    tournamentPodiumSnapshots.map((snapshot) => [snapshot.seasonId, snapshot.topIds]),
  )
  const seenSeasons: string[] = []
  const seenSet = new Set<string>()
  for (const match of completedMatchesChronological) {
    if (!seenSet.has(match.season_id)) {
      seenSet.add(match.season_id)
      seenSeasons.push(match.season_id)
    }
  }

  let currentTop3: string[] = []
  for (const seasonId of seenSeasons) {
    result.set(seasonId, currentTop3)
    const endedTop3 = snapshotBySeason.get(seasonId)
    if (endedTop3) {
      currentTop3 = endedTop3
    }
  }
  return result
}

/**
 * Counts Top-3 "Giant Kills" per winning player across completed rated matches using each
 * tournament's pre-tournament Top 3 snapshot (`giantsBySeasonId`).
 * Each opponent who entered that tournament in Top 3 and loses awards +1 kill to each winner
 * (beating two Top-3 opponents in the same doubles game awards +2 kills).
 */
export function computeGiantSlayerStats({
  completedMatchesChronological,
  giantsBySeasonId,
  allowedMatchIds,
}: {
  completedMatchesChronological: readonly FinishedMatchForRatings[]
  giantsBySeasonId: ReadonlyMap<string, readonly string[]>
  allowedMatchIds?: ReadonlySet<string>
}): Map<string, GiantSlayerStat> {
  const stats = new Map<string, GiantSlayerStat>()
  if (giantsBySeasonId.size === 0) return stats
  if (allowedMatchIds && allowedMatchIds.size === 0) return stats

  for (let i = 0; i < completedMatchesChronological.length; i++) {
    const match = completedMatchesChronological[i]!
    if (allowedMatchIds && !allowedMatchIds.has(match.id)) continue
    const topIds = giantsBySeasonId.get(match.season_id)
    if (!topIds || topIds.length === 0) continue

    const pair = toDoublesMatchPlayers(match)
    if (!pair) continue

    const giantSet = new Set(topIds)
    const top1Id = topIds[0] ?? null
    let giantsOnLosingSide = 0
    let top1OnLosingSide = 0
    for (const loserId of pair.loserPoolIds) {
      if (giantSet.has(loserId)) {
        giantsOnLosingSide += 1
        if (top1Id && loserId === top1Id) top1OnLosingSide += 1
      }
    }
    if (giantsOnLosingSide === 0) continue

    for (const winnerId of pair.winnerPoolIds) {
      const prev = stats.get(winnerId)
      stats.set(winnerId, {
        kills: (prev?.kills ?? 0) + giantsOnLosingSide,
        top1Kills: (prev?.top1Kills ?? 0) + top1OnLosingSide,
        lastKillIndex: i,
      })
    }
  }
  return stats
}

/**
 * Counts shutdowns of opponents entering a match on an active win streak >= MIN_WIN_STREAK (3W).
 * Tracks streaks chronologically across all completed matches and credits +1 shutdown to each
 * winner per >=3W losing opponent when the match falls within `allowedMatchIds` (season-scoped).
 */
export function computeFrostbiteStats({
  completedMatchesChronological,
  allowedMatchIds,
}: {
  completedMatchesChronological: readonly FinishedMatchForRatings[]
  allowedMatchIds?: ReadonlySet<string>
}): Map<string, FrostbiteStat> {
  const stats = new Map<string, FrostbiteStat>()
  if (allowedMatchIds && allowedMatchIds.size === 0) return stats

  const streaks = new Map<string, number>()
  for (let i = 0; i < completedMatchesChronological.length; i++) {
    const match = completedMatchesChronological[i]!
    const pair = toDoublesMatchPlayers(match)
    if (!pair) continue

    if (!allowedMatchIds || allowedMatchIds.has(match.id)) {
      let snappedCount = 0
      let maxSnapped = 0
      for (const loserId of new Set(pair.loserPoolIds)) {
        const prior = streaks.get(loserId) ?? 0
        if (prior >= MIN_WIN_STREAK) {
          snappedCount += 1
          if (prior > maxSnapped) maxSnapped = prior
        }
      }
      if (snappedCount > 0) {
        for (const winnerId of new Set(pair.winnerPoolIds)) {
          const prev = stats.get(winnerId)
          stats.set(winnerId, {
            shutdowns: (prev?.shutdowns ?? 0) + snappedCount,
            maxStreakSnapped: Math.max(prev?.maxStreakSnapped ?? 0, maxSnapped),
            lastShutdownIndex: i,
          })
        }
      }
    }

    for (const id of pair.winnerPoolIds) {
      streaks.set(id, (streaks.get(id) ?? 0) + 1)
    }
    for (const id of pair.loserPoolIds) {
      streaks.set(id, 0)
    }
  }
  return stats
}

function compareGiantSlayerUnderdog(
  a: PlayerRankingRow,
  b: PlayerRankingRow,
): number {
  const aUnranked = a.provisional || a.rank === null
  const bUnranked = b.provisional || b.rank === null
  if (aUnranked !== bUnranked) return aUnranked ? -1 : 1
  if (!aUnranked && !bUnranked && a.rank !== b.rank) return b.rank! - a.rank!
  if (a.rating !== b.rating) return a.rating - b.rating
  return 0
}

function compareRowRankOrder(
  a: PlayerRankingRow,
  b: PlayerRankingRow,
  indexById: Map<string, number>,
): number {
  const aRanked = !a.provisional && a.rank !== null
  const bRanked = !b.provisional && b.rank !== null
  if (aRanked !== bRanked) return aRanked ? -1 : 1
  if (aRanked && bRanked && a.rank !== b.rank) return a.rank! - b.rank!
  if (a.rating !== b.rating) return b.rating - a.rating
  return (indexById.get(a.id) ?? 0) - (indexById.get(b.id) ?? 0)
}

/**
 * Resolves Podium honors (Top 1 consecutive 1x-5x, Top 2, Top 3 — strictly ranked players only,
 * decided by RP on Ranked boards and Rating on standard boards; never given to unranked/provisional rows)
 * and the exclusive Active Win Streak (3W-7W+, ties broken by higher rank).
 * Anyone active — including Top 1, Top 2, or Top 3 — may hold the Win Streak title (2 animations overlap).
 */
export function resolveRankingHonors({
  rows,
  tournamentPodiums = [],
  activeStreaks,
  bettingChampion = null,
  giantSlayerStats,
  frostbiteStats,
  executionerWins,
}: {
  rows: readonly PlayerRankingRow[]
  tournamentPodiums?: readonly (readonly string[])[]
  activeStreaks: ReadonlyMap<string, number>
  bettingChampion?: {
    playerId: string
    consecutiveCount: number
    latestNetProfit: string
    latestSeasonName: string
  } | null
  giantSlayerStats?: ReadonlyMap<string, GiantSlayerStat>
  frostbiteStats?: ReadonlyMap<string, FrostbiteStat>
  executionerWins?: ReadonlyMap<string, number>
}): RankingHonors {
  const activeRows = rows.filter((row) => row.status === 'active')
  if (activeRows.length === 0) return EMPTY_RANKING_HONORS

  const indexById = new Map(rows.map((row, index) => [row.id, index]))

  // Top 1, 2, 3 strictly belong to ranked players (placed by RP on Ranked boards, or >=5 rated on Rating boards).
  const rankedActive = activeRows.filter((row) => !row.provisional && row.rank !== null)
  const top1Id = rankedActive.find((row) => row.rank === 1)?.id ?? null
  const top2Id = rankedActive.find((row) => row.rank === 2)?.id ?? null
  const top3Id = rankedActive.find((row) => row.rank === 3)?.id ?? null

  let top1: RankingHonors['top1'] = null
  if (top1Id) {
    const count = countPodiumFinishes(tournamentPodiums, top1Id, 0)
    const stage = podiumStageForCount(count) ?? 1
    top1 = { playerId: top1Id, count, stage }
  }
  const top2 = top2Id && top2Id !== top1Id ? { playerId: top2Id } : null
  const top3 = top3Id && top3Id !== top1Id && top3Id !== top2Id ? { playerId: top3Id } : null

  // Win Streak: ANY active player (>= 3W), including Top 1/2/3 (2 animations can overlap).
  let streakRow: PlayerRankingRow | null = null
  let bestStreak = 0
  for (const row of activeRows) {
    const count = activeStreaks.get(row.id) ?? 0
    if (count < MIN_WIN_STREAK) continue
    if (
      !streakRow ||
      count > bestStreak ||
      (count === bestStreak && compareRowRankOrder(row, streakRow, indexById) < 0)
    ) {
      streakRow = row
      bestStreak = count
    }
  }

  let streak: RankingHonors['streak'] = null
  if (streakRow) {
    const stage = streakStageForCount(bestStreak)
    if (stage) {
      streak = { playerId: streakRow.id, count: bestStreak, stage }
    }
  }

  let betting: RankingHonors['betting'] = null
  if (bettingChampion) {
    const activeMatch = activeRows.find((row) => row.id === bettingChampion.playerId)
    const stage = bettingStageForCount(bettingChampion.consecutiveCount)
    if (activeMatch && stage) {
      betting = {
        playerId: bettingChampion.playerId,
        count: bettingChampion.consecutiveCount,
        stage,
        latestNetProfit: bettingChampion.latestNetProfit,
        latestSeasonName: bettingChampion.latestSeasonName,
      }
    }
  }

  let giantSlayer: RankingHonors['giantSlayer'] = null
  if (giantSlayerStats && giantSlayerStats.size > 0) {
    const podiumIds = new Set<string>(
      [top1?.playerId, top2?.playerId, top3?.playerId].filter((id): id is string => Boolean(id)),
    )
    let bestRow: PlayerRankingRow | null = null
    let bestStat: GiantSlayerStat | null = null

    for (const row of activeRows) {
      if (podiumIds.has(row.id)) continue
      const stat = giantSlayerStats.get(row.id)
      if (!stat || stat.kills < MIN_GIANT_SLAYER_KILLS) continue
      if (!bestRow || !bestStat) {
        bestRow = row
        bestStat = stat
        continue
      }
      const isBetter =
        stat.kills > bestStat.kills ||
        (stat.kills === bestStat.kills && stat.top1Kills > bestStat.top1Kills) ||
        (stat.kills === bestStat.kills &&
          stat.top1Kills === bestStat.top1Kills &&
          compareGiantSlayerUnderdog(row, bestRow) < 0) ||
        (stat.kills === bestStat.kills &&
          stat.top1Kills === bestStat.top1Kills &&
          compareGiantSlayerUnderdog(row, bestRow) === 0 &&
          stat.lastKillIndex > bestStat.lastKillIndex) ||
        (stat.kills === bestStat.kills &&
          stat.top1Kills === bestStat.top1Kills &&
          compareGiantSlayerUnderdog(row, bestRow) === 0 &&
          stat.lastKillIndex === bestStat.lastKillIndex &&
          (indexById.get(row.id) ?? 0) < (indexById.get(bestRow.id) ?? 0))

      if (isBetter) {
        bestRow = row
        bestStat = stat
      }
    }

    if (bestRow && bestStat) {
      const stage = giantSlayerStageForCount(bestStat.kills)
      if (stage) {
        giantSlayer = {
          playerId: bestRow.id,
          kills: bestStat.kills,
          top1Kills: bestStat.top1Kills,
          stage,
        }
      }
    }
  }

  let frostbite: RankingHonors['frostbite'] = null
  if (frostbiteStats && frostbiteStats.size > 0) {
    const podiumIds = new Set<string>(
      [top1?.playerId, top2?.playerId, top3?.playerId].filter((id): id is string => Boolean(id)),
    )
    let bestRow: PlayerRankingRow | null = null
    let bestStat: FrostbiteStat | null = null

    for (const row of activeRows) {
      if (podiumIds.has(row.id)) continue
      const stat = frostbiteStats.get(row.id)
      if (!stat || stat.shutdowns < MIN_FROSTBITE_SHUTDOWNS) continue
      if (!bestRow || !bestStat) {
        bestRow = row
        bestStat = stat
        continue
      }
      const rowHasOther = row.id === giantSlayer?.playerId
      const bestHasOther = bestRow.id === giantSlayer?.playerId
      const isBetter =
        stat.shutdowns > bestStat.shutdowns ||
        (stat.shutdowns === bestStat.shutdowns && stat.maxStreakSnapped > bestStat.maxStreakSnapped) ||
        (stat.shutdowns === bestStat.shutdowns &&
          stat.maxStreakSnapped === bestStat.maxStreakSnapped &&
          stat.lastShutdownIndex > bestStat.lastShutdownIndex) ||
        (stat.shutdowns === bestStat.shutdowns &&
          stat.maxStreakSnapped === bestStat.maxStreakSnapped &&
          stat.lastShutdownIndex === bestStat.lastShutdownIndex &&
          Number(rowHasOther) < Number(bestHasOther)) ||
        (stat.shutdowns === bestStat.shutdowns &&
          stat.maxStreakSnapped === bestStat.maxStreakSnapped &&
          stat.lastShutdownIndex === bestStat.lastShutdownIndex &&
          rowHasOther === bestHasOther &&
          compareRowRankOrder(row, bestRow, indexById) < 0)

      if (isBetter) {
        bestRow = row
        bestStat = stat
      }
    }

    if (bestRow && bestStat) {
      const stage = frostbiteStageForCount(bestStat.shutdowns)
      if (stage) {
        frostbite = {
          playerId: bestRow.id,
          shutdowns: bestStat.shutdowns,
          maxStreakSnapped: bestStat.maxStreakSnapped,
          stage,
        }
      }
    }
  }

  const byPlayerId: Record<string, PlayerHonorEntry> = {}
  const ensure = (id: string): PlayerHonorEntry => {
    if (!byPlayerId[id]) byPlayerId[id] = { podium: null, streak: null }
    return byPlayerId[id]!
  }

  if (top1) ensure(top1.playerId).podium = { kind: 'top1', count: top1.count, stage: top1.stage }
  for (const position of [1, 2] as const) {
    const current = position === 1 ? top2 : top3
    if (!current) continue
    const count = countPodiumFinishes(tournamentPodiums, current.playerId, position)
    const stage = podiumStageForCount(count) ?? 1
    ensure(current.playerId).podium = { kind: position === 1 ? 'top2' : 'top3', count, stage }
  }
  if (streak) ensure(streak.playerId).streak = { count: streak.count, stage: streak.stage }
  if (betting) {
    ensure(betting.playerId).betting = {
      count: betting.count,
      stage: betting.stage,
      latestNetProfit: betting.latestNetProfit,
      latestSeasonName: betting.latestSeasonName,
    }
  }
  if (giantSlayer) {
    ensure(giantSlayer.playerId).giantSlayer = {
      kills: giantSlayer.kills,
      top1Kills: giantSlayer.top1Kills,
      stage: giantSlayer.stage,
    }
  }
  if (frostbite) {
    ensure(frostbite.playerId).frostbite = {
      shutdowns: frostbite.shutdowns,
      maxStreakSnapped: frostbite.maxStreakSnapped,
      stage: frostbite.stage,
    }
  }

  const executionerCandidate = executionerWins?.size
    ? activeRows
        .map(row => ({
          playerId: row.id,
          count: executionerWins.get(row.id) ?? 0,
          hasAnimation: Boolean(byPlayerId[row.id]),
          rank: row.rank ?? Infinity,
        }))
        .filter(candidate => candidate.count > 0)
        .sort((a, b) => b.count - a.count
          || Number(a.hasAnimation) - Number(b.hasAnimation)
          || a.rank - b.rank
          || a.playerId.localeCompare(b.playerId))[0]
    : undefined
  const executioner = executionerCandidate && {
    playerId: executionerCandidate.playerId,
    count: executionerCandidate.count,
    stage: podiumStageForCount(executionerCandidate.count)!,
  }

  return { byPlayerId, top1, top2, top3, streak, betting, giantSlayer, frostbite, executioner }
}

/** 48-hour live showcase window (2026-12-14T14:55:00Z -> 2026-12-16T14:55:00Z). */
export const HONOR_SHOWCASE_START_MS = Date.parse('2026-12-14T14:55:00Z')
export const HONOR_SHOWCASE_END_MS = HONOR_SHOWCASE_START_MS + 48 * 60 * 60 * 1000

export function isHonorShowcaseActive(now = Date.now()): boolean {
  return now >= HONOR_SHOWCASE_START_MS && now < HONOR_SHOWCASE_END_MS
}

export function selectPodiumRows(
  rows: readonly PlayerRankingRow[],
  honors?: RankingHonors,
  now = Date.now(),
): PlayerRankingRow[] {
  if (isHonorShowcaseActive(now) && honors) {
    const byId = new Map(rows.filter((row) => row.status === 'active').map((row) => [row.id, row]))
    const showcaseIds = [honors.top1?.playerId, honors.top2?.playerId, honors.top3?.playerId].filter(
      (id): id is string => Boolean(id && byId.has(id)),
    )
    if (showcaseIds.length > 0) {
      return showcaseIds.map((id) => byId.get(id)!)
    }
  }
  return rows.filter((row) => row.status === 'active' && !row.provisional && row.rank !== null && row.rank <= 3)
}

export function getExecutionerTheme(stage: HonorStage): ExclusiveHonorTheme {
  return {
    frameLevel: stage >= 4 ? 'supreme' : 'royal',
    trimColor: stage >= 4 ? '#a855f7' : '#9333ea',
    trimAccent: stage >= 5 ? '#f5f3ff' : '#e9d5ff',
    rankTint: stage >= 5 ? '#ffffff' : '#e9d5ff',
    deltaTint: '#d8b4fe',
    gleamDur: stage >= 4 ? '2.8s' : '3.8s',
    padYClass: stage >= 4 ? 'py-3.5' : 'py-2.5',
    crestSizeClass: stage >= 4 ? 'w-12 min-[420px]:w-15' : 'w-11 min-[420px]:w-14',
    rankTextClass: stage >= 4 ? 'text-base font-black' : 'text-sm font-bold',
    nameTextClass:
      stage >= 4
        ? 'text-[15px] font-extrabold tracking-tight text-white'
        : 'font-bold tracking-tight text-[#f3e8ff]',
    crestClass: 'honor-crest-storm',
    crestStyle: STORM_CREST_VARS[stage],
    fallbackBg:
      'radial-gradient(ellipse at 74% 48%, rgba(168, 85, 247, 0.34), transparent 54%), radial-gradient(ellipse at 22% 55%, rgba(126, 34, 206, 0.24), transparent 58%), linear-gradient(112deg, #12071e, #090814 76%)',
  }
}

function hashSeed(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function deterministicShuffle<T>(items: readonly T[], seedKey: string): T[] {
  const result = items.slice()
  let state = hashSeed(seedKey) || 1
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    const tmp = result[i]!
    result[i] = result[j]!
    result[j] = tmp
  }
  return result
}

/**
 * Temporarily assigns every portrait/video honor animation (Top 1/2/3, Giant Slayer, Frostbite,
 * Oracle, Executioner) to distinct random active players for the 48-hour showcase window so
 * everyone can see all animations live. Keeps real On Fire (`streak`) strictly on its genuine
 * current holder and never grants On Fire to anyone else. Reverts automatically after 48 hours.
 */
export function applyHonorShowcase({
  honors,
  rows,
  leagueId,
  now = Date.now(),
}: {
  honors: RankingHonors
  rows: readonly PlayerRankingRow[]
  leagueId: string
  now?: number
}): RankingHonors {
  if (now < HONOR_SHOWCASE_START_MS || now >= HONOR_SHOWCASE_END_MS) return honors
  const activeIds = rows
    .filter((row) => row.status === 'active')
    .map((row) => row.id)
    .sort()
  if (activeIds.length === 0) return honors

  const shuffled = deterministicShuffle(activeIds, `${leagueId}:honor-showcase-2026-12-14`)
  const pick = (index: number): string | null => shuffled[index] ?? null

  const byPlayerId: Record<string, PlayerHonorEntry> = {}
  const ensure = (id: string): PlayerHonorEntry => {
    if (!byPlayerId[id]) byPlayerId[id] = { podium: null, streak: null }
    return byPlayerId[id]!
  }

  const top1Id = pick(0)
  const top2Id = pick(1)
  const top3Id = pick(2)
  const giantSlayerId = pick(3)
  const frostbiteId = pick(4)
  const oracleId = pick(5)

  const top1 = top1Id ? { playerId: top1Id, count: 5, stage: 5 as HonorStage } : null
  const top2 = top2Id ? { playerId: top2Id } : null
  const top3 = top3Id ? { playerId: top3Id } : null
  const giantSlayer = giantSlayerId
    ? { playerId: giantSlayerId, kills: 10, top1Kills: 3, stage: 5 as HonorStage }
    : null
  const frostbite = frostbiteId
    ? { playerId: frostbiteId, shutdowns: 5, maxStreakSnapped: 7, stage: 5 as HonorStage }
    : null
  const betting = oracleId
    ? {
        playerId: oracleId,
        count: 5,
        stage: 5 as HonorStage,
        latestNetProfit: '0',
        latestSeasonName: '',
      }
    : null

  if (top1) ensure(top1.playerId).podium = { kind: 'top1', count: top1.count, stage: top1.stage }
  if (top2) ensure(top2.playerId).podium = { kind: 'top2', count: 5, stage: 5 }
  if (top3) ensure(top3.playerId).podium = { kind: 'top3', count: 5, stage: 5 }
  if (giantSlayer) {
    ensure(giantSlayer.playerId).giantSlayer = {
      kills: giantSlayer.kills,
      top1Kills: giantSlayer.top1Kills,
      stage: giantSlayer.stage,
    }
  }
  if (frostbite) {
    ensure(frostbite.playerId).frostbite = {
      shutdowns: frostbite.shutdowns,
      maxStreakSnapped: frostbite.maxStreakSnapped,
      stage: frostbite.stage,
    }
  }
  if (betting) {
    ensure(betting.playerId).betting = {
      count: betting.count,
      stage: betting.stage,
      latestNetProfit: betting.latestNetProfit,
      latestSeasonName: betting.latestSeasonName,
    }
  }

  // Strictly preserve On Fire ONLY on the player who genuinely currently holds it.
  const streak = honors.streak
  if (streak) {
    ensure(streak.playerId).streak = { count: streak.count, stage: streak.stage }
  }

  // Pick a distinct player without another honor for Executioner so their profile plays it directly.
  const executionerId =
    shuffled.slice(6).find((id) => !byPlayerId[id]) ??
    shuffled[6] ??
    honors.executioner?.playerId ??
    null
  const executioner = executionerId
    ? { playerId: executionerId, count: 5, stage: 5 as HonorStage }
    : undefined

  return {
    byPlayerId,
    top1,
    top2,
    top3,
    streak,
    betting,
    giantSlayer,
    frostbite,
    executioner,
  }
}
