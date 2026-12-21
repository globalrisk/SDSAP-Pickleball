import { useMemo } from 'react'
import { usePlayerRankings } from './usePlayerRankings'
import { useRankingHonors } from './useRankingHonors'
import {
  EMPTY_RANKING_HONORS,
  visibleBettingHonor,
  type PlayerHonorEntry,
  type HonorStage,
  type RankingHonors,
} from '../lib/rankingHonors'
import { getHonorPortrait, type HonorPortrait } from '../lib/honorBackdropRenderer'
import type { PlayerRankingRow } from '../types'

export interface SideHonorSummary {
  /** Highest-prestige podium on this side: 0 = none, 1 = King, 2 = General, 3 = Knight */
  podiumMode: 0 | 1 | 2 | 3
  /** Upper-row podium (or sole podium when not split) */
  topPodiumMode: 0 | 1 | 2 | 3
  /** Lower-row podium when two distinct podium players share this side (0 when not split) */
  bottomPodiumMode: 0 | 1 | 2 | 3
  /** True when two distinct podium teammates trigger the diagonal rift split on this side */
  hasSplit: boolean
  podiumStage: number
  /** 0 = none, 1..5 = 4W..8W+ fire */
  fireStage: 0 | HonorStage
  /** 0 = none, 1..5 = Giant Slayer Grim Reaper (2/4/6/8/10+ Top-3 kills) */
  giantSlayerStage: number
  /** 0 = none, 1..5 = Frostbite Lich King (1..5+ >=4W streak shutdowns) */
  frostbiteStage: number
  /** 0 = none, 1..5 = Executioner (11-0 shutout wins) */
  executionerStage: 0 | HonorStage
  portraits: HonorPortrait[]
  hasHonor: boolean
  /** Highest-prestige honor entry on this side for rim & glow styling */
  primaryEntry: PlayerHonorEntry | null
}

const EMPTY_SIDE_HONOR: SideHonorSummary = {
  podiumMode: 0,
  topPodiumMode: 0,
  bottomPodiumMode: 0,
  hasSplit: false,
  podiumStage: 1,
  fireStage: 0,
  giantSlayerStage: 0,
  frostbiteStage: 0,
  executionerStage: 0,
  portraits: [],
  hasHonor: false,
  primaryEntry: null,
}

export function resolveSideHonor(
  playerIds: readonly (string | undefined)[],
  honors: RankingHonors,
): SideHonorSummary {
  let podiumMode: 0 | 1 | 2 | 3 = 0
  let podiumStage = 1
  let fireStage: 0 | HonorStage = 0
  let giantSlayerStage = 0
  let frostbiteStage = 0
  let executionerStage: 0 | HonorStage = 0
  let bestPodium: PlayerHonorEntry['podium'] = null
  let bestBetting: PlayerHonorEntry['betting'] = null
  const portraits: HonorPortrait[] = []
  let bestStreak: PlayerHonorEntry['streak'] = null
  let bestGiantSlayer: PlayerHonorEntry['giantSlayer'] = null
  let bestFrostbite: PlayerHonorEntry['frostbite'] = null
  const orderedPodiums: Array<1 | 2 | 3> = []

  for (const id of playerIds) {
    if (!id) continue
    const isExec = honors.executioner?.playerId === id
    if (isExec && honors.executioner!.stage > executionerStage) {
      executionerStage = honors.executioner!.stage
    }
    const entry = honors.byPlayerId[id]
    const portrait = entry ? getHonorPortrait(entry) : null
    const resolvedPortrait =
      portrait ?? (isExec ? { kind: 'executioner' as const, stage: honors.executioner!.stage } : null)
    if (resolvedPortrait && !portraits.some((item) => item.kind === resolvedPortrait.kind)) {
      portraits.push(resolvedPortrait)
    }
    if (!entry) continue
    const betting = visibleBettingHonor(entry)
    if (betting && (!bestBetting || betting.stage > bestBetting.stage)) bestBetting = betting
    if (entry.podium) {
      const mode: 1 | 2 | 3 =
        entry.podium.kind === 'top1' ? 1 : entry.podium.kind === 'top2' ? 2 : 3
      if (!orderedPodiums.includes(mode)) {
        orderedPodiums.push(mode)
      }
      if (podiumMode === 0 || mode < podiumMode) {
        podiumMode = mode
        podiumStage = entry.podium.stage ?? 1
        bestPodium = entry.podium
      }
    }
    if (entry.streak && entry.streak.stage > fireStage) {
      fireStage = entry.streak.stage
      bestStreak = entry.streak
    }
    if (entry.giantSlayer && entry.giantSlayer.stage > giantSlayerStage) {
      giantSlayerStage = entry.giantSlayer.stage
      bestGiantSlayer = entry.giantSlayer
    }
    if (entry.frostbite && entry.frostbite.stage > frostbiteStage) {
      frostbiteStage = entry.frostbite.stage
      bestFrostbite = entry.frostbite
    }
  }

  if (podiumMode === 0 && fireStage === 0 && giantSlayerStage === 0 && frostbiteStage === 0 && executionerStage === 0 && !bestBetting) return EMPTY_SIDE_HONOR
  const hasSplit = orderedPodiums.length >= 2
  const topPodiumMode: 0 | 1 | 2 | 3 = hasSplit ? orderedPodiums[0]! : podiumMode
  const bottomPodiumMode: 0 | 1 | 2 | 3 = hasSplit ? orderedPodiums[1]! : 0

  return {
    podiumMode,
    topPodiumMode,
    bottomPodiumMode,
    hasSplit,
    podiumStage,
    fireStage,
    giantSlayerStage,
    frostbiteStage,
    executionerStage,
    portraits,
    hasHonor: true,
    primaryEntry: {
      podium: bestPodium,
      streak: bestStreak,
      ...(bestBetting ? { betting: bestBetting } : {}),
      ...(bestGiantSlayer ? { giantSlayer: bestGiantSlayer } : {}),
      ...(bestFrostbite ? { frostbite: bestFrostbite } : {}),
    },
  }
}

export function useMatchPlayerMeta(): {
  rankingsById: Map<string, PlayerRankingRow>
  honors: RankingHonors
  isRankedLeagueBoard: boolean
} {
  const { data: rankings } = usePlayerRankings()
  const honors = useRankingHonors(rankings)
  const rankingsById = useMemo(
    () => new Map((rankings ?? []).map((row) => [row.id, row])),
    [rankings],
  )
  const isRankedLeagueBoard = Boolean(rankings?.[0]?.ranked)
  return {
    rankingsById,
    honors: honors ?? EMPTY_RANKING_HONORS,
    isRankedLeagueBoard,
  }
}

function podiumFallbackLayer(mode: 0 | 1 | 2 | 3, xPct: number, yPct: number): string | null {
  if (mode === 1) return `radial-gradient(ellipse at ${xPct}% ${yPct}%, rgba(235, 169, 69, 0.34), transparent 56%)`
  if (mode === 2) return `radial-gradient(ellipse at ${xPct}% ${yPct}%, rgba(190, 61, 49, 0.24), transparent 56%)`
  if (mode === 3) return `radial-gradient(ellipse at ${xPct}% ${yPct}%, rgba(108, 156, 196, 0.22), transparent 52%)`
  return null
}

export function matchCardFallbackBg(left: SideHonorSummary, right: SideHonorSummary): string {
  const layers: string[] = []
  if (left.hasSplit) {
    const topL = podiumFallbackLayer(left.topPodiumMode, 18, 26)
    const botL = podiumFallbackLayer(left.bottomPodiumMode, 18, 76)
    if (topL) layers.push(topL)
    if (botL) layers.push(botL)
  } else {
    const singleL = podiumFallbackLayer(left.podiumMode, 18, 45)
    if (singleL) layers.push(singleL)
  }
  if (left.giantSlayerStage > 0) {
    layers.push(
      'radial-gradient(ellipse at 24% 48%, rgba(148, 163, 184, 0.24), transparent 52%), radial-gradient(ellipse at 28% 26%, rgba(220, 38, 38, 0.22), transparent 44%)',
    )
  }
  if (left.frostbiteStage > 0) {
    layers.push(
      'radial-gradient(ellipse at 24% 48%, rgba(56, 189, 248, 0.26), transparent 54%), radial-gradient(ellipse at 28% 26%, rgba(14, 165, 233, 0.20), transparent 46%)',
    )
  }
  if (left.executionerStage > 0) {
    layers.push('radial-gradient(ellipse at 24% 48%, rgba(168, 85, 247, 0.28), transparent 54%)')
  }
  if (left.primaryEntry?.betting) {
    layers.push('radial-gradient(ellipse at 24% 48%, rgba(16, 185, 129, 0.30), transparent 54%)')
  }
  if (left.fireStage > 0) layers.push('radial-gradient(ellipse at 22% 94%, rgba(234, 88, 12, 0.34), transparent 56%)')

  if (right.hasSplit) {
    const topR = podiumFallbackLayer(right.topPodiumMode, 82, 26)
    const botR = podiumFallbackLayer(right.bottomPodiumMode, 82, 76)
    if (topR) layers.push(topR)
    if (botR) layers.push(botR)
  } else {
    const singleR = podiumFallbackLayer(right.podiumMode, 82, 45)
    if (singleR) layers.push(singleR)
  }
  if (right.giantSlayerStage > 0) {
    layers.push(
      'radial-gradient(ellipse at 76% 48%, rgba(148, 163, 184, 0.24), transparent 52%), radial-gradient(ellipse at 72% 26%, rgba(220, 38, 38, 0.22), transparent 44%)',
    )
  }
  if (right.frostbiteStage > 0) {
    layers.push(
      'radial-gradient(ellipse at 76% 48%, rgba(56, 189, 248, 0.26), transparent 54%), radial-gradient(ellipse at 72% 26%, rgba(14, 165, 233, 0.20), transparent 46%)',
    )
  }
  if (right.executionerStage > 0) {
    layers.push('radial-gradient(ellipse at 76% 48%, rgba(168, 85, 247, 0.28), transparent 54%)')
  }
  if (right.primaryEntry?.betting) {
    layers.push('radial-gradient(ellipse at 76% 48%, rgba(16, 185, 129, 0.30), transparent 54%)')
  }
  if (right.fireStage > 0) layers.push('radial-gradient(ellipse at 78% 94%, rgba(234, 88, 12, 0.34), transparent 56%)')

  layers.push('linear-gradient(120deg, #0d1322 0%, #090c14 100%)')
  return layers.join(', ')
}
