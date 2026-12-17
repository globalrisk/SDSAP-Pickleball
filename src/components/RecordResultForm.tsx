import { useConfirm } from '../lib/confirmation'
import { Link } from 'react-router-dom'
import { useLeague } from '../context/LeagueContext'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  cancelMatch,
  fetchMatchResultSnapshot,
  recordResult,
  recordForfeit,
  revertMatchToScheduled,
} from '../lib/api'
import { useSeason } from '../context/SeasonContext'
import { useUndoResult } from '../context/undoResult'
import {
  decideMatchSaveRecovery,
  isLikelyConnectionError,
  type MatchResultSnapshot,
} from '../lib/matchSaveRecovery'
import {
  MatchResultValidationError,
  resultFromScores,
  type MatchResultValidationCode,
} from '../lib/matchResultValidation'
import type { MatchWithTeams } from '../types'
import { validateTeamDuelScore } from '../lib/teamDuelSchedule'

interface RecordResultFormProps {
  match: MatchWithTeams
  editing?: boolean
  onDone?: () => void
  compact?: boolean
  onSaved?: (result: SavedMatchResult) => void
}

export interface SavedMatchResult {
  type: 'result' | 'revert' | 'cancel'
  winnerTeamId: string | null
}

type ResultMutationPayload = (
  | { type: 'result'; winnerTeamId: string; homeScore: number; awayScore: number }
  | { type: 'forfeit'; winnerTeamId: string; forfeitTeamId: string }
  | { type: 'revert' }
  | { type: 'cancel' }
) & {
  reconcile?: boolean
}

class MatchSaveConflictError extends Error {}

const btnPrimary =
  'min-h-11 w-full rounded-lg bg-emerald-600 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50 sm:py-2'
const btnGhost =
  'min-h-11 w-full rounded-lg border border-slate-700 bg-slate-900/80 px-4 py-3 text-sm font-semibold text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-50 sm:py-2'
const inputClass =
  'min-h-11 w-full rounded-lg border border-slate-700 bg-[#070a12] px-3 py-2 text-base font-bold text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 sm:text-sm'

export function RecordResultForm({
  match,
  editing = false,
  onDone,
  compact = false,
  onSaved,
}: RecordResultFormProps) {
  const confirm = useConfirm()
  const { leaguePath } = useLeague()
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const { selectedSeason } = useSeason()
  const { offerUndo } = useUndoResult()
  const [homeScore, setHomeScore] = useState(
    match.home_score != null ? String(match.home_score) : '',
  )
  const [awayScore, setAwayScore] = useState(
    match.away_score != null ? String(match.away_score) : '',
  )
  const [error, setError] = useState<string | null>(null)
  const [validationCode, setValidationCode] = useState<MatchResultValidationCode | null>(null)
  const errorId = useId()
  const homeInput = useRef<HTMLInputElement>(null)
  const awayInput = useRef<HTMLInputElement>(null)
  const scoreInvalid = (score: string) => !Number.isInteger(Number(score)) || Number(score) < 0
  const homeInvalid = validationCode === 'scoresRequired' ? homeScore === ''
    : validationCode === 'scoresInvalid' ? scoreInvalid(homeScore)
    : validationCode === 'scoresTied'
  const awayInvalid = validationCode === 'scoresRequired' ? awayScore === ''
    : validationCode === 'scoresInvalid' ? scoreInvalid(awayScore)
    : validationCode === 'scoresTied'
  const [failedPayload, setFailedPayload] = useState<ResultMutationPayload | null>(
    null,
  )
  const expectedBeforeSave = useRef<MatchResultSnapshot>({
    status: match.status,
    winnerTeamId: match.winner_team_id,
    homeScore: match.home_score,
    awayScore: match.away_score,
  })

  function desiredSnapshot(payload: ResultMutationPayload): MatchResultSnapshot {
    if (payload.type === 'cancel') {
      return {
        status: 'cancelled',
        winnerTeamId: null,
        homeScore: null,
        awayScore: null,
      }
    }
    if (payload.type === 'revert') {
      return {
        status: 'scheduled',
        winnerTeamId: null,
        homeScore: null,
        awayScore: null,
      }
    }
    if (payload.type === 'forfeit') return { status: 'forfeit', winnerTeamId: payload.winnerTeamId, homeScore: null, awayScore: null }
    return {
      status: 'completed',
      winnerTeamId: payload.winnerTeamId,
      homeScore: payload.homeScore,
      awayScore: payload.awayScore,
    }
  }

  const mutation = useMutation({
    mutationFn: async (payload: ResultMutationPayload) => {
      const desired = desiredSnapshot(payload)
      if (payload.reconcile) {
        const current = await fetchMatchResultSnapshot(match.id)
        const decision = decideMatchSaveRecovery(
          current,
          expectedBeforeSave.current,
          desired,
        )
        if (decision === 'already-saved') return
        if (decision === 'conflict') throw new MatchSaveConflictError()
      }

      if (payload.type === 'revert') {
        await revertMatchToScheduled(match.id)
        return
      }
      if (payload.type === 'cancel') {
        await cancelMatch(match.id)
        return
      }
      const reviewedLineup = match.duel_sequence_number != null || match.mixer_sequence_number != null ? match : undefined
      if (payload.type === 'result') {
        await recordResult(match.id, {
          winnerTeamId: payload.winnerTeamId,
          homeScore: payload.homeScore,
          awayScore: payload.awayScore,
        }, undefined, reviewedLineup)
      }
      if (payload.type === 'forfeit') {
        await recordForfeit(match.id, payload.forfeitTeamId, match.home_team_id, match.away_team_id, undefined, reviewedLineup)
      }
    },
    onSuccess: async (_data, payload) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['matches', selectedSeason?.id] }),
        queryClient.invalidateQueries({ queryKey: ['player-rankings'] }),
        queryClient.invalidateQueries({ queryKey: ['player-pool'] }),
        queryClient.invalidateQueries({ queryKey: ['player-profile'] }),
        queryClient.invalidateQueries({ queryKey: ['bets'] }),
        queryClient.invalidateQueries({ queryKey: ['pickle-points'] }),
      ])
      setError(null)
      setValidationCode(null)
      setFailedPayload(null)
      const winnerTeamId = payload.type === 'result' || payload.type === 'forfeit' ? payload.winnerTeamId : null
      if (winnerTeamId) {
        const winnerName =
          winnerTeamId === match.home_team_id
            ? match.home_team.name
            : match.away_team.name
        const savedAt = new Date().toLocaleTimeString(i18n.language, {
          hour: '2-digit',
          minute: '2-digit',
        })
        offerUndo({
          matchId: match.id,
          message: t('record.savedWinnerAt', { name: winnerName, time: savedAt }),
        })
      }
      onSaved?.({ type: payload.type === 'cancel' ? 'cancel' : payload.type === 'revert' ? 'revert' : 'result', winnerTeamId })
      onDone?.()
    },
    onError: (err: Error, payload) => {
      if (err.message?.startsWith('DUEL_SUB_STALE:')) {
        setFailedPayload(null)
        setError(t('matchReplacement.errors.DUEL_SUB_STALE'))
        void queryClient.invalidateQueries({ queryKey: ['matches', match.season_id] })
        return
      }
      if (err instanceof MatchSaveConflictError) {
        setFailedPayload(null)
        setError(t('record.saveConflict'))
        void queryClient
          .invalidateQueries({ queryKey: ['matches', selectedSeason?.id] })
          .then(() => onDone?.())
        return
      }
      if (isLikelyConnectionError(err)) {
        setFailedPayload({ ...payload, reconcile: undefined })
        setError(t('record.saveUnconfirmed'))
        return
      }
      setFailedPayload(null)
      setError(err instanceof MatchResultValidationError ? t(`record.validation.${err.code}`) : err.message)
    },
  })

  function submitPayload(payload: ResultMutationPayload, reconcile = false) {
    setError(null)
    if (!navigator.onLine) {
      setFailedPayload({ ...payload, reconcile: undefined })
      setError(t('record.offlineNotSaved'))
      return
    }
    mutation.mutate({ ...payload, reconcile })
  }

  function handleSave() {
    setValidationCode(null)
    if (homeScore === '' || awayScore === '') {
      setFailedPayload(null)
      setValidationCode('scoresRequired')
      setError(t('record.scoresRequired'))
      if (homeScore === '') homeInput.current?.focus()
      else awayInput.current?.focus()
      return
    }
    try {
      const result = resultFromScores(
        match.home_team_id,
        match.away_team_id,
        Number(homeScore),
        Number(awayScore),
      )
      if (match.duel_sequence_number != null) {
        try { validateTeamDuelScore(result.homeScore, result.awayScore) }
        catch { setError(t('leagueDuel.scoreRule')); return }
      }
      submitPayload({ type: 'result', ...result }, failedPayload !== null)
    } catch (err) {
      setFailedPayload(null)
      if (err instanceof MatchResultValidationError) {
        setValidationCode(err.code)
        setError(t(`record.validation.${err.code}`))
        if (err.code === 'scoresInvalid' && !scoreInvalid(homeScore)) awayInput.current?.focus()
        else homeInput.current?.focus()
      } else {
        setError(err instanceof Error ? err.message : String(err))
      }
      return
    }
  }

  async function handleRevert() {
    if (!await confirm(t('record.confirmRevert'), { tone: 'danger' })) return
    submitPayload({ type: 'revert' }, failedPayload !== null)
  }

  async function handleForfeit(forfeitTeamId: string) {
    const name = forfeitTeamId === match.home_team_id ? match.home_team.name : match.away_team.name
    if (!await confirm(t('leagueDuel.forfeitConfirm', { name }), { tone: 'danger' })) return
    submitPayload({ type: 'forfeit', forfeitTeamId, winnerTeamId: forfeitTeamId === match.home_team_id ? match.away_team_id : match.home_team_id }, failedPayload !== null)
  }

  async function handleCancel() {
    if (!await confirm(t('record.cancelConfirm'), { tone: 'danger' })) return
    submitPayload({ type: 'cancel' }, failedPayload !== null)
  }

  return (
    <div
      className={
        compact
          ? 'mt-4 border-t border-white/10 pt-4'
          : 'mt-4 rounded-xl border border-dashed border-slate-700 bg-slate-950/75 p-3 sm:p-4'
      }
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-300">
          {editing ? t('record.editTitle') : t('record.title')}
        </p>
      </div>

      {mutation.isPending ? (
        <p
          className="mb-3 rounded-lg border border-sky-400/30 bg-sky-950/50 px-3 py-2 text-xs font-semibold text-sky-200"
          role="status"
          aria-live="polite"
        >
          {t('record.saving')}
        </p>
      ) : null}

      {error ? (
        <div
          id={errorId}
          className="mb-3 rounded-lg border border-rose-500/40 bg-rose-950/55 px-3 py-2 text-xs text-rose-200"
          role="alert"
        >
          <p>{validationCode ? t(`record.validation.${validationCode}`) : error}</p>
          {error.includes('BET_CORRECTION') ? <Link className="mt-2 inline-flex min-h-11 items-center font-bold text-rose-100 underline" to={leaguePath('/bets')}>{t('bets.useCorrection')}</Link> : null}
          {failedPayload ? (
            <button
              type="button"
              disabled={mutation.isPending}
              onClick={() => submitPayload(failedPayload, true)}
              className="mt-2 min-h-10 rounded-lg bg-rose-600 px-3 py-2 font-bold text-white hover:bg-rose-500 disabled:opacity-50"
            >
              {t('record.retrySave')}
            </button>
          ) : null}
        </div>
      ) : null}

      {editing && onDone && (
        <button
          type="button"
          onClick={onDone}
          className="mb-3 min-h-11 w-full rounded-lg border border-amber-400/50 bg-amber-950/50 px-4 py-3 text-sm font-semibold text-amber-200 hover:bg-amber-900/50 sm:py-2"
        >
          {t('common.cancel')}
        </button>
      )}

      <div className="mb-3 grid grid-cols-2 gap-2">
        <label className="min-w-0">
          <span className="mb-1 block truncate text-xs font-semibold text-slate-300">
            {match.home_team.name}
          </span>
          <input
            ref={homeInput}
            aria-invalid={homeInvalid}
            aria-describedby={homeInvalid ? errorId : undefined}
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            required
            disabled={mutation.isPending}
            placeholder={t('record.scorePlaceholder')}
            value={homeScore}
            onChange={(e) => {
              setHomeScore(e.target.value)
              if (validationCode) { setValidationCode(null); setError(null) }
            }}
            className={`${inputClass} ${homeInvalid ? 'border-rose-400 bg-rose-950/40 ring-1 ring-rose-400' : ''}`}
          />
        </label>
        <label className="min-w-0">
          <span className="mb-1 block truncate text-xs font-semibold text-slate-300">
            {match.away_team.name}
          </span>
          <input
            ref={awayInput}
            aria-invalid={awayInvalid}
            aria-describedby={awayInvalid ? errorId : undefined}
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            required
            disabled={mutation.isPending}
            placeholder={t('record.scorePlaceholder')}
            value={awayScore}
            onChange={(e) => {
              setAwayScore(e.target.value)
              if (validationCode) { setValidationCode(null); setError(null) }
            }}
            className={`${inputClass} ${awayInvalid ? 'border-rose-400 bg-rose-950/40 ring-1 ring-rose-400' : ''}`}
          />
        </label>
      </div>

      <button
        type="button"
        disabled={mutation.isPending}
        onClick={handleSave}
        className={btnPrimary}
      >
        {t('record.saveResult')}
      </button>

      {match.duel_sequence_number != null ? <details className="mt-3 text-sm">
        <summary className="min-h-11 cursor-pointer py-2 font-semibold text-amber-300">{t('leagueDuel.forfeit')}</summary>
        <p className="mb-2 text-xs text-slate-400">{t('leagueDuel.forfeitHelp')}</p>
        <div className="flex flex-wrap gap-2">{[match.home_team, match.away_team].map((team) => <button key={team.id} type="button" disabled={mutation.isPending} onClick={() => handleForfeit(team.id)} className="min-h-11 rounded-lg border border-amber-400/40 bg-amber-950/40 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-900/40 disabled:opacity-50">{t('leagueDuel.forfeitSide', { name: team.name })}</button>)}</div>
      </details> : null}

      {match.status === 'scheduled' && !editing ? (
        <div className="mt-3 border-t border-slate-800/80 pt-3">
          <button
            type="button"
            disabled={mutation.isPending}
            onClick={handleCancel}
            className="min-h-11 w-full rounded-lg border border-rose-500/35 bg-rose-950/35 px-4 py-3 text-sm font-semibold text-rose-200 hover:border-rose-400/60 hover:bg-rose-950/60 hover:text-rose-100 disabled:opacity-50 sm:py-2"
          >
            {t('record.cancelMatch')}
          </button>
          <p className="mt-2 text-xs text-slate-400">{t('record.cancelHelp')}</p>
        </div>
      ) : null}

      {editing && (
        <button
          type="button"
          disabled={mutation.isPending}
          onClick={handleRevert}
          className={`${btnGhost} mt-2`}
        >
          {t('record.clearResult')}
        </button>
      )}
    </div>
  )
}
