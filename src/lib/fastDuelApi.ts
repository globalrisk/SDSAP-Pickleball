import { supabase } from './supabase'
import { decodeFastDuelOption, decodeFastDuelSplit, fastDuelSplitCount, isFastDuelSplitId } from './fastDuel'
import type { DuelScheduleOption, DuelSearchInput, DuelSplit } from './flexibleDuel'

export interface DuelPreview { split: DuelSplit; option: DuelScheduleOption }
export interface DuelBalanceResult {
  status: 'proved' | 'feasible' | 'impossible' | 'unknown'
  cap: number | null
  ruledOutThrough: number | null
  preview?: DuelPreview
}
export interface FastDuelResult {
  preview?: DuelPreview
  balance?: DuelBalanceResult
  status: 'FEASIBLE' | 'INFEASIBLE' | 'UNKNOWN'
  totalSplits: number
  provenInfeasibleSplitIds: string[]
}
export interface DuelSearchProgress {
  phase: 'screening' | 'optimizing'; checked: number; total: number
}
export interface DuelRequestContext { leagueId: string; seasonId: string; revision: number; fingerprint: string }
interface FastDuelSearchRequest {
  seenSplitIds: string[]; skipSplitIds: string[]; attempt: number; currentSplitId?: string; refine?: boolean
}

function readPreview(input: DuelSearchInput, squads: unknown, raw: unknown): DuelPreview {
  const split = decodeFastDuelSplit(input, squads)
  return { split, option: decodeFastDuelOption(input, split, raw) }
}

async function* solverEvents(input: DuelSearchInput, context: DuelRequestContext, search: object, signal: AbortSignal) {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  if (!data.session) throw new Error('SOLVER_UNAUTHORIZED')
  const total = fastDuelSplitCount(input.pool.length / 2)
  const splitIdLength = input.pool.reduce((length, player) => length + player.id.length + 1, -1)
  // A result can include every canonical split ID, plus a schedule and metadata.
  const maxEventLength = total * (splitIdLength + 3) + 64_000
  const response = await fetch('/api/duel-solve', { method: 'POST', signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` },
    body: JSON.stringify({ ...context, ...search, settings: input.settings }) })
  if (!response.ok) {
    const error = await response.json().catch(() => ({})) as { error?: string }
    throw new Error(error.error ?? 'SOLVER_UNAVAILABLE')
  }
  if (!response.body || !response.headers.get('Content-Type')?.includes('application/x-ndjson')) throw new Error('SOLVER_UNAVAILABLE')
  const reader = response.body.getReader(), decoder = new TextDecoder()
  let buffer = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      let newline: number
      while ((newline = buffer.indexOf('\n')) >= 0) {
        if (newline > maxEventLength) throw new Error('SOLVER_INVALID_RESULT')
        const line = buffer.slice(0, newline); buffer = buffer.slice(newline + 1)
        if (!line.trim()) continue
        const event = JSON.parse(line)
        signal.throwIfAborted()
        if (event.type === 'error') throw new Error(event.error ?? 'SOLVER_FAILED')
        yield event
      }
      if (buffer.length > maxEventLength) throw new Error('SOLVER_INVALID_RESULT')
      if (done) break
    }
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock() }
}


export async function requestFastDuel(
  input: DuelSearchInput, context: DuelRequestContext, search: FastDuelSearchRequest,
  signal: AbortSignal, onProgress: (progress: DuelSearchProgress) => void,
  onPreview?: (preview: DuelPreview) => void,
): Promise<FastDuelResult> {
  const total = search.refine ? 1 : fastDuelSplitCount(input.pool.length / 2)
  const searchMode = search.refine ? 'refine' : search.currentSplitId ? 'shuffle' : 'generate'
  const validatePreview = (squads: unknown, option: unknown) => {
    const preview = readPreview(input, squads, option)
    const proof = preview.option.solver?.coverageProof
    const validSplit = search.refine ? preview.split.id === search.currentSplitId : preview.split.id !== search.currentSplitId
    if (!validSplit || (proof && proof !== (search.currentSplitId ? 'squads' : 'roster'))) {
      throw new Error('SOLVER_INVALID_RESULT')
    }
    return preview
  }
  const { refine: _refine, ...request } = search
  for await (const event of solverEvents(input, context, { ...request, searchMode }, signal)) {
    if (event.type === 'squadProgress') {
      if ((event.phase !== 'screening' && event.phase !== 'optimizing') || event.total !== total
        || !Number.isInteger(event.checked) || event.checked < 0 || event.checked > total) throw new Error('SOLVER_INVALID_RESULT')
      onProgress({ phase: event.phase, checked: event.checked, total })
    }
    if (event.type === 'preview' && onPreview) {
      if (!Array.isArray(event.options) || event.options.length !== 1) throw new Error('SOLVER_INVALID_RESULT')
      onPreview(validatePreview(event.squads, event.options[0]))
    }
    if (event.type === 'result') {
      const result = event.result
      if (!result) throw new Error('SOLVER_CANCELLED')
      if (result.scope !== (search.refine ? 'squads' : 'roster') || result.totalSplits !== total || !Array.isArray(result.options) || result.options.length > 1
        || !['FEASIBLE', 'INFEASIBLE', 'UNKNOWN'].includes(result.status) || (result.status === 'FEASIBLE') !== (result.options.length === 1)
        || !Array.isArray(result.provenInfeasibleSplitIds) || result.provenInfeasibleSplitIds.length > total
        || new Set(result.provenInfeasibleSplitIds).size !== result.provenInfeasibleSplitIds.length
        || !result.provenInfeasibleSplitIds.every((id: unknown) => isFastDuelSplitId(input, id))) throw new Error('SOLVER_INVALID_RESULT')
      const summary: FastDuelResult = { status: result.status, totalSplits: total, provenInfeasibleSplitIds: result.provenInfeasibleSplitIds }
      if (result.balance !== undefined) {
        if (search.currentSplitId || result.status !== 'INFEASIBLE') throw new Error('SOLVER_INVALID_RESULT')
        summary.balance = decodeBalance(input, result.balance)
      }
      return result.options.length ? { ...summary, preview: validatePreview(result.squads, result.options[0]) } : summary
    }
  }
  throw new Error('SOLVER_UNAVAILABLE')
}

function isBalanceCap(value: unknown): value is number {
  return typeof value === 'number' && value >= .5 && value <= 1
    && Math.abs(value * 10_000 - Math.round(value * 10_000)) < 1e-8
}

function decodeBalance(input: DuelSearchInput, raw: unknown): DuelBalanceResult {
  if (!raw || typeof raw !== 'object') throw new Error('SOLVER_INVALID_RESULT')
  const result = raw as Record<string, unknown>
  const { status, cap, ruledOutThrough, witness } = result
  if ((status !== 'proved' && status !== 'feasible' && status !== 'impossible' && status !== 'unknown')
    || (ruledOutThrough !== null && !isBalanceCap(ruledOutThrough))) throw new Error('SOLVER_INVALID_RESULT')
  if (status === 'unknown' || status === 'impossible') {
    if (cap !== null || witness !== null || (status === 'impossible') !== (ruledOutThrough === 1)) throw new Error('SOLVER_INVALID_RESULT')
    return { status, cap, ruledOutThrough }
  }
  if (!isBalanceCap(cap) || !witness || typeof witness !== 'object' || !('squads' in witness) || !('option' in witness) || (ruledOutThrough !== null && ruledOutThrough >= cap)
    || (status === 'proved' && Math.round(cap * 10_000) !== (ruledOutThrough === null ? 5000 : Math.round(ruledOutThrough * 10_000) + 1))) {
    throw new Error('SOLVER_INVALID_RESULT')
  }
  return { status, cap, ruledOutThrough,
    preview: readPreview({ ...input, settings: { ...input.settings, maxMatchProbability: cap } }, witness.squads, witness.option) }
}

export async function requestDuelBalance(
  input: DuelSearchInput, context: DuelRequestContext, signal: AbortSignal, onProgress: (cap: number) => void,
  currentSplitId?: string,
): Promise<DuelBalanceResult> {
  for await (const event of solverEvents(input, context, { searchMode: 'balance', currentSplitId }, signal)) {
    if (event.type === 'balanceProgress') {
      if (!isBalanceCap(event.cap)) throw new Error('SOLVER_INVALID_RESULT')
      onProgress(event.cap)
    }
    if (event.type === 'balanceResult') {
      const result = event.result
      if (!result) throw new Error('SOLVER_CANCELLED')
      const balance = decodeBalance(input, result)
      if (balance.preview && balance.preview.split.id === currentSplitId) throw new Error('SOLVER_INVALID_RESULT')
      return balance
    }
  }
  throw new Error('SOLVER_UNAVAILABLE')
}
