import { buildRankingRows, MIN_RATING_DEVIATION, PROVISIONAL_MATCH_COUNT, teamWinProbability } from './ratings'
import { ratingActivityDate } from './ratingInactivity'
import { toDoublesMatchPlayers, type FinishedMatchForRatings } from './ratingReplay'
import type { League, PoolPlayer, PlayerRankingRow } from '../types'

export const rankedLeague = import.meta.env.VITE_RANKED_LEAGUE_ID || '11111111-1111-4111-8111-111111111111'
// Keep the original configured ladder and support every newly created league.
// A ranked season still starts only after explicit admin confirmation.
export type RankingScope = Pick<League, 'id' | 'equal_ranked_start'>
export function usesRanked(league: RankingScope) {
  return league.id === rankedLeague || league.equal_ranked_start === true
}

export interface RankedSeason {
  number: number
  started_at: string
  ended_at: string | null
  scoring_version?: 'legacy' | 'convergence' | 'climb' | 'balanced'
  openings: Record<string, number>
  final_rows: PlayerRankingRow[] | null
}
export type Period = Pick<RankedSeason,'number'|'started_at'|'ended_at'|'scoring_version'>

export function periodAt(periods: Period[], date: string) {
  const time = Date.parse(date)
  return periods.find(p => Date.parse(p.started_at) <= time && (!p.ended_at || time < Date.parse(p.ended_at)))
}

export function rankedSeasonMatches(matches: readonly FinishedMatchForRatings[], period: Period) {
  const tournamentsInSeason = new Map<string, boolean>()
  // A tournament's first rated result determines which ranked season owns it.
  return matches.flatMap(match => {
    const players = toDoublesMatchPlayers(match)
    const date = ratingActivityDate(match)
    if (!players || !date) return []
    const inSeason = tournamentsInSeason.get(match.season_id) ?? Boolean(periodAt([period], date))
    tournamentsInSeason.set(match.season_id, inSeason)
    return inSeason ? [{ match, players }] : []
  })
}

const tiers = [
  'Iron',
  'Bronze',
  'Silver',
  'Gold',
  'Platinum',
  'Emerald',
  'Diamond',
  'Master',
  'Grandmaster',
  'Challenger',
] as const

const viTiers = [
  'Sắt',
  'Đồng',
  'Bạc',
  'Vàng',
  'Bạch Kim',
  'Lục Bảo',
  'Kim Cương',
  'Cao Thủ',
  'Đại Cao Thủ',
  'Thách Đấu',
] as const

const BRONZE_START = 1000
const IRON_START = BRONZE_START - 200
const MASTER_START = BRONZE_START + 6 * 200
const GRANDMASTER_START = MASTER_START + 100
const CHALLENGER_START = GRANDMASTER_START + 100

/** Representative score for each of the 10 LoL rank tiers (Iron through Challenger). */
export const TIER_LEGEND_SCORES = [
  BRONZE_START - 50,
  BRONZE_START,
  BRONZE_START + 200,
  BRONZE_START + 400,
  BRONZE_START + 600,
  BRONZE_START + 800,
  BRONZE_START + 1000,
  MASTER_START,
  GRANDMASTER_START,
  CHALLENGER_START,
] as const

export function division(score: number, lang?: string) {
  const rp = Math.round(score)
  const index = rp < BRONZE_START
    ? 0
    : rp < MASTER_START
      ? 1 + Math.floor((rp - BRONZE_START) / 200)
      : rp < GRANDMASTER_START
        ? 7
        : rp < CHALLENGER_START
          ? 8
          : 9
  const name = lang?.startsWith('vi') ? viTiers[index]! : tiers[index]!
  const span = index === 7 || index === 8 ? 100 : 50
  const next = index === 0 && rp < IRON_START + 50
    ? IRON_START + 50
    : index === 7
      ? GRANDMASTER_START
      : index === 8
        ? CHALLENGER_START
        : rp + 50 - ((rp % 50 + 50) % 50)
  const divIndex = index === 0
    ? Math.max(0, Math.floor((rp - IRON_START) / 50))
    : Math.floor((rp - BRONZE_START) / 50) % 4
  const label = index >= 7
    ? name
    : name + ' ' + ['IV', 'III', 'II', 'I'][divIndex]
  return { index, name, label, next, span, rp }
}

export function getRankProgress(score: number, lang?: string) {
  const current = division(score, lang)
  if (current.index === tiers.length - 1) return null

  const threshold = current.next
  const span = current.span
  const remaining = threshold - current.rp
  return {
    nextRank: division(threshold, lang).label,
    earned: Math.max(0, span - remaining),
    span,
    remaining,
  }
}

export interface Game {
  id: string
  event: string
  quarter: number
  finished: boolean
  winners: string[]
  losers?: string[]
  resultRecordedAt?: string | null
  /** Optional pre-match global TrueSkill win probability for the winning side. */
  winProbability?: number | null
}
export interface Entry { pool_player_id: string; match_id: string; rating: number }
export const PLACEMENTS = 5
const RECOVERY_WINS = 10
// A fixed cutoff keeps previously recorded results on their original RP rules.
const STREAK_BONUS_START = Date.parse('2026-12-14T07:11:31Z')
// Streak and recovery bonuses stack in seasons opened after this cutoff.
const STREAK_DURING_RECOVERY_SEASON_START = Date.parse('2026-12-14T07:20:37Z')

export interface Ranked {
  placements: ('W' | 'L')[]
  placementRp?: number
  previousRank?: number
  q: number
  periods?: Period[]
  rp: number
  official: number
  peak?: number
  best?: number
  wins: number
  streakArrows?: number
  climbBoost?: boolean
  movement: number
  delta: number
  openings: Record<number, number>
  points: Record<string, { rp: number; q: number; delta: number }>
  finish?: { reveal: boolean; id: string; previous: number; score: number; promotion: boolean; record: boolean; change: number }
}

export const CONVERGENCE_SCORING = 'convergence'
export const CLIMB_SCORING = 'climb'
export const BALANCED_SCORING = 'balanced'
const CLIMB_BOOST_DISPLAY_GAP = 5
const BALANCED_K = 36

/** Legacy 'climb' opening formula (compressed toward 1400). */
export function climbOpening(rating: number): number {
  return Math.min(rating - 50, 1400 + 0.5 * (rating - 1500))
}

/** Soft-compresses opening RP toward 1300 (Silver II) while keeping every player at least 50 RP below skill. */
export function balancedOpening(rating: number): number {
  return Math.min(rating - 50, 1300 + 0.5 * (rating - 1500))
}

export function usesClimbBoost(scoringVersion?: RankedSeason['scoring_version']): boolean {
  return scoringVersion === CLIMB_SCORING || scoringVersion === BALANCED_SCORING
}

export function usesRoundedRp(scoringVersion?: RankedSeason['scoring_version']): boolean {
  return scoringVersion === CONVERGENCE_SCORING || scoringVersion === CLIMB_SCORING || scoringVersion === BALANCED_SCORING
}

export function rankedPeriods(seasons: RankedSeason[]): Period[] {
  return seasons.map(({ number, started_at, ended_at, scoring_version }) => ({
    number, started_at, ended_at, scoring_version,
  }))
}

function convergenceChange(skillBefore: number, rpBefore: number, base: number): number {
  const gap = skillBefore - rpBefore
  const distance = Math.abs(gap)
  const rate = Math.min(0.5, distance / 150)
  const correction = Math.sign(gap) * Math.min(10, distance, Math.abs(base) * rate)
  return base + correction
}

function climbChange(skillBefore: number, rpBefore: number, change: number, isPlacement: boolean): number {
  if (isPlacement) {
    return change >= 0 ? change * 3 : change
  }
  const base = change * 2
  const gap = skillBefore - rpBefore
  if (gap <= 0) return base
  const rate = Math.min(0.5, gap / 150)
  const boost = Math.min(15, gap, Math.abs(base) * rate)
  return base + boost
}

function balancedWinProbability(
  game: Game,
  matchSkillBefore: ReadonlyMap<string, number>,
  skills: ReadonlyMap<string, number>,
): number | null {
  if (!game.losers?.length || game.winners.length === 0) return null
  const toEstablished = (ids: readonly string[]) => {
    const out = []
    for (const id of ids) {
      const rating = matchSkillBefore.get(id) ?? skills.get(id)
      if (rating === undefined || !Number.isFinite(rating)) return null
      out.push({ rating, rd: MIN_RATING_DEVIATION, volatility: 0 })
    }
    return out
  }
  const winners = toEstablished(game.winners)
  const losers = toEstablished(game.losers)
  if (!winners || !losers) return null
  return teamWinProbability(winners, losers)
}

function balancedChange(skillBefore: number, rpBefore: number, base: number, isPlacement: boolean): number {
  if (isPlacement) {
    return base >= 0 ? base * 1.5 : base * 0.75
  }
  const gap = skillBefore - rpBefore
  if (gap > 0) {
    const rate = Math.min(0.45, gap / 200)
    const boost = Math.min(8, gap, Math.abs(base) * rate)
    return base + boost
  }
  if (gap < -100) {
    const excess = -gap - 100
    const rate = Math.min(0.35, excess / 200)
    const drag = Math.min(6, excess, Math.abs(base) * rate)
    return base - drag
  }
  return base
}

export function hasRank(ranked?: Ranked): boolean {
  // Older season snapshots recorded placement as part of the tournament finish.
  return ranked?.placementRp != null || ranked?.finish != null
}

export function ladder(pool: PoolPlayer[], history: Entry[], games: Game[], current: number, seasons: RankedSeason[] = []): PlayerRankingRow[] {
  if (!Number.isInteger(current) || current < 1) throw new Error('Invalid ranked season')
  const active = seasons.at(-1)
  const convergence = active?.scoring_version === CONVERGENCE_SCORING
  const climb = active?.scoring_version === CLIMB_SCORING
  const balanced = active?.scoring_version === BALANCED_SCORING
  const modern = convergence || climb || balanced
  const streakDuringRecovery = modern || (active != null
    && Date.parse(active.started_at) >= STREAK_DURING_RECOVERY_SEASON_START)
  const periods = rankedPeriods(seasons)
  const counts = new Map<string, number>()
  const skills = new Map(pool.map(p => [p.id, p.initial_rating]))
  const byMatch = new Map<string, Entry[]>()
  const previousSkill = new Map(skills)
  const skillBeforeEntry = new Map<Entry, number>()
  for (const row of history) {
    // History is ordered by the TrueSkill replay sequence and includes
    // matches outside the ranked season. Their RP is simply skipped.
    if (modern) {
      const previous = previousSkill.get(row.pool_player_id)
      if (previous !== undefined) skillBeforeEntry.set(row, previous)
      previousSkill.set(row.pool_player_id, row.rating)
    }
    const entries = byMatch.get(row.match_id) ?? []
    entries.push(row)
    byMatch.set(row.match_id, entries)
  }
  const states = new Map<string, Ranked>()
  const winStreaks = new Map<string, number>()
  // Players enter the standings after their fifth placement match. Equal hidden
  // scores keep everyone still in placements alphabetical.
  function standings() {
    const eligible = new Map<string,number>()
    const players = pool.map(p => {
      const s = states.get(p.id)!
      const placed = hasRank(s)
      if (placed) eligible.set(p.id, PROVISIONAL_MATCH_COUNT)
      return { ...p, rating: placed ? s.rp : 0 }
    })
    return buildRankingRows(players, eligible)
  }
  function reset(q: number) {
    winStreaks.clear()
    counts.clear()
    for (const p of pool) {
      const old = states.get(p.id)
      const openingSkill = modern ? p.initial_rating : skills.get(p.id)!
      const fallbackRp = balanced
        ? balancedOpening(openingSkill)
        : climb
          ? climbOpening(openingSkill)
          : openingSkill - 100
      const rp = active?.openings[p.id] ?? fallbackRp
      states.set(p.id, { q, periods, rp, official: rp, placements: [], previousRank: old?.q === q-1 && hasRank(old) ? Math.round(old.rp) : undefined, wins: 0, peak: undefined, best: old?.best,
        openings: { ...old?.openings, [q]: rp }, points: old?.points ?? {}, delta: 0, movement: 0 })
    }
  }
  const rankedIds = new Set(games.map(g => g.id))
  for (const row of history) {
    if (rankedIds.has(row.match_id)) continue
    skills.set(row.pool_player_id, row.rating)
  }
  // Archived points are immutable. Replay only matches from the open season.
  if (active) {
    for (const season of seasons) {
      for (const row of season.final_rows ?? []) {
        if (!row.ranked) continue
        const old = states.get(row.id)
        states.set(row.id, { ...row.ranked,
          points: { ...old?.points, ...row.ranked.points },
          openings: { ...old?.openings, ...row.ranked.openings } })
      }
    }
  }
  let q = active ? current - 1 : 0
  let before: PlayerRankingRow[] = []
  let participants = new Set<string>()
  for (const [i, game] of games.entries()) {
    if (game.quarter < q || game.quarter > current) throw new Error('Ranked events are out of chronological order')
    while (q < game.quarter) reset(++q)
    if (games[i-1]?.event !== game.event) {
      before = standings()
      participants = new Set()
    }
    const bonusEnabled = modern || Date.parse(game.resultRecordedAt ?? '') >= STREAK_BONUS_START
    const matchEntries = byMatch.get(game.id) ?? []
    const matchSkillBefore = balanced
      ? new Map(matchEntries.flatMap(entry => {
          const prev = skillBeforeEntry.get(entry)
          return prev !== undefined ? [[entry.pool_player_id, prev] as const] : []
        }))
      : null
    const winProb = balanced
      ? (typeof game.winProbability === 'number'
        && Number.isFinite(game.winProbability)
        && game.winProbability >= 0
        && game.winProbability <= 1
        ? game.winProbability
        : matchSkillBefore
          ? balancedWinProbability(game, matchSkillBefore, skills)
          : null)
      : null
    for (const row of matchEntries) {
      const id = row.pool_player_id
      const state = states.get(id)
      if (!state) continue
      participants.add(id)
      const skillBefore = modern ? skillBeforeEntry.get(row)! : skills.get(id)!
      const change = row.rating - skillBefore
      const recovery = state.wins < RECOVERY_WINS
      const win = game.winners.includes(id)
      const streak = win ? (winStreaks.get(id) ?? 0) + 1 : 0
      winStreaks.set(id, streak)
      const streakBonus = bonusEnabled && (streakDuringRecovery || !recovery) && streak >= 3
        ? climb
          ? Math.min(12, (streak - 1) * 2)
          : Math.min(6, streak - 1)
        : 0
      const previous = state.rp
      const isPlacement = state.placements.length < PLACEMENTS
      const balancedBase = winProb != null
        ? (win ? 1 : -1) * BALANCED_K * (1 - winProb)
        : Math.max(-30, Math.min(30, change * 1.2))
      const matchRp = balanced
        ? balancedChange(skillBefore, previous, balancedBase, isPlacement)
        : climb
          ? climbChange(skillBefore, previous, change, isPlacement)
          : convergence
            ? convergenceChange(skillBefore, previous, change)
            : change * (recovery ? 1 : 1.5) + (win && recovery ? 10 : 0)
      state.rp += matchRp + streakBonus
      if (isPlacement) {
        state.placements.push(win ? 'W' : 'L')
        if (state.placements.length === PLACEMENTS) state.placementRp = Math.round(state.rp)
      }
      if (win) state.wins++
      skills.set(id, row.rating)
      counts.set(id, (counts.get(id) ?? 0) + 1)
      state.points[game.id] = { rp: state.rp, q, delta: state.rp - previous }
    }
    if (game.finished && games[i+1]?.event !== game.event) {
      for (const id of participants) {
        const s = states.get(id)!
        if (s.placements.length < PLACEMENTS) continue
        const previous = s.official
        const score = Math.round(s.rp)
        const base = before.find(p => p.id === id)!
        s.finish = { reveal: !s.finish, id: game.event, previous, score, change: modern ? score - Math.round(base.rating) : Math.round(s.rp-base.rating),
          promotion: s.finish != null && !base.provisional && score > Math.round(previous) && division(score).label !== division(previous).label,
          record: s.best !== undefined && score > s.best }
        s.official = score
        s.peak = Math.max(s.peak ?? score, score)
        s.best = Math.max(s.best ?? score, score)
      }
    }
  }
  while (q < current) { reset(++q); before = [] }
  return standings().map(row => {
    const ranked = states.get(row.id)!
    if (row.status === 'active' && (streakDuringRecovery || ranked.wins >= RECOVERY_WINS)) {
      ranked.streakArrows = Math.max(0, Math.min(5, (winStreaks.get(row.id) ?? 0) - 2))
    }
    if ((climb || balanced) && row.status === 'active' && !row.provisional) {
      const currentSkill = previousSkill.get(row.id)
      ranked.climbBoost = currentSkill !== undefined && currentSkill - ranked.rp >= CLIMB_BOOST_DISPLAY_GAP
    }
    const base = before.find(p => p.id === row.id)
    ranked.movement = base?.rank && row.rank ? base.rank - row.rank : 0
    if (base && !row.provisional) {
      ranked.delta = modern
        ? Math.round(row.rating) - Math.round(base.rating)
        : Math.round(row.rating - base.rating)
    }
    return { ...row, matchesPlayed: counts.get(row.id) ?? 0, ranked }
  })
}
