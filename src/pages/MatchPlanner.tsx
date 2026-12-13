import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '../components/LanguageSwitcher'
import { ErrorState, LoadingState, SetupBanner } from '../components/Layout'
import { useAuth } from '../context/AuthContext'
import { useLeague } from '../context/LeagueContext'
import { useSeason } from '../context/SeasonContext'
import { useRotationRealtime } from '../hooks/useRotationRealtime'
import {
  fetchRotationSnapshot,
  replaceRotationEvent,
  resetRotationEvent,
  returnRotationMatchToQueue,
  rotationSnapshotQueryKey,
  saveRotationResult,
  startRotationMatch,
} from '../lib/rotationApi'
import { createRefreshCoordinator } from '../lib/refreshCoordinator'
import {
  generateRotationSchedule,
  getNextRotationPlannedRound,
  getRotationPlannedRestRoundMatchIds,
  getRotationStartableMatchIds,
  isRotationPlannedRestRound,
  recommendRotationMatch,
  validateRotationConfiguration,
} from '../lib/rotationSchedule'
import {
  buildRotationStandings,
  getRotationPodium,
  validateRotationScore,
} from '../lib/rotationStandings'
import type {
  RotationMatch,
  RotationPlayer,
  RotationStanding,
} from '../lib/rotationTypes'

const inputClass =
  'min-h-11 w-full rounded-xl border border-slate-700 bg-[#070a12] px-3 py-2 text-base text-white placeholder:text-slate-500 shadow-sm focus:border-cyan-400 sm:text-sm'
const primaryButton =
  'inline-flex min-h-11 items-center justify-center rounded-xl bg-cyan-600 px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-50'
const secondaryButton =
  'inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-bold text-cyan-200 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-50'

type MobilePlannerSection = 'courts' | 'queue' | 'standings'

function sourcePlayerIds(count: number) {
  return Array.from({ length: count }, (_, index) => `player-${index + 1}`)
}

function newSeed() {
  return Math.floor(Math.random() * 2_147_483_647)
}

function waitForLoadingPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => window.setTimeout(resolve, 40))
  })
}

function matchPlayerIds(match: RotationMatch) {
  return [
    match.team_a_player_1_id,
    match.team_a_player_2_id,
    match.team_b_player_1_id,
    match.team_b_player_2_id,
  ]
}

function playerName(playersById: ReadonlyMap<string, RotationPlayer>, id: string) {
  return playersById.get(id)?.name ?? '—'
}

function PlayerQueueFilter({
  players,
  value,
  onChange,
}: {
  players: RotationPlayer[]
  value: string
  onChange: (playerId: string) => void
}) {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const orderedPlayers = useMemo(
    () => [...players].sort((a, b) => a.display_order - b.display_order),
    [players],
  )
  const selectedPlayer = players.find((player) => player.id === value)

  useEffect(() => {
    if (!isOpen) return

    function closeOnOutsidePress(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false)
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setIsOpen(false)
    }

    document.addEventListener('pointerdown', closeOnOutsidePress)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePress)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [isOpen])

  function choosePlayer(playerId: string) {
    onChange(playerId)
    setIsOpen(false)
  }

  const options = [
    { id: '', name: t('rotation.allPlayers') },
    ...orderedPlayers.map((player) => ({ id: player.id, name: player.name })),
  ]

  return (
    <div ref={containerRef} className="relative mt-4">
      <p id="rotation-queue-player-filter-label" className="mb-1.5 text-xs font-black uppercase tracking-wider text-cyan-300">
        {t('rotation.filterByPlayer')}
      </p>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-labelledby="rotation-queue-player-filter-label rotation-queue-player-filter"
        id="rotation-queue-player-filter"
        onClick={() => setIsOpen((current) => !current)}
        className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-slate-700 bg-[#070a12] px-4 py-3 text-left text-sm font-black text-white shadow-sm transition hover:border-cyan-400/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b111e]"
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-cyan-600 text-white shadow-sm" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 5h18M6 12h12m-9 7h6" />
          </svg>
        </span>
        <span className="min-w-0 flex-1 truncate">{selectedPlayer?.name ?? t('rotation.allPlayers')}</span>
        <svg
          viewBox="0 0 20 20"
          className={`size-5 shrink-0 text-cyan-300 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          fill="currentColor"
          aria-hidden="true"
        >
          <path fillRule="evenodd" d="M5.22 7.22a.75.75 0 011.06 0L10 10.94l3.72-3.72a.75.75 0 111.06 1.06l-4.25 4.25a.75.75 0 01-1.06 0L5.22 8.28a.75.75 0 010-1.06z" clipRule="evenodd" />
        </svg>
      </button>
      {isOpen ? (
        <div
          role="listbox"
          aria-labelledby="rotation-queue-player-filter-label"
          className="absolute inset-x-0 top-full z-30 mt-2 max-h-72 space-y-1 overflow-y-auto rounded-2xl border border-slate-700 bg-[#0d1424] p-2 shadow-2xl"
        >
          {options.map((option) => {
            const selected = option.id === value
            return (
              <button
                key={option.id || 'all'}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => choosePlayer(option.id)}
                className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${selected ? 'bg-cyan-600 text-white shadow-sm' : 'text-slate-200 hover:bg-slate-800 hover:text-white'}`}
              >
                <span className={`size-2.5 rounded-full ${selected ? 'bg-white' : 'bg-cyan-400'}`} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{option.name}</span>
                {selected ? (
                  <svg viewBox="0 0 20 20" className="size-4 shrink-0" fill="currentColor" aria-hidden="true">
                    <path fillRule="evenodd" d="M16.704 5.29a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.296-7.296a1 1 0 011.408 0z" clipRule="evenodd" />
                  </svg>
                ) : null}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

function MatchTeams({
  match,
  playersById,
  compact = false,
}: {
  match: RotationMatch
  playersById: ReadonlyMap<string, RotationPlayer>
  compact?: boolean
}) {
  const { t } = useTranslation()
  const teamClass = compact
    ? 'rounded-lg border border-slate-800 bg-[#0b111e] px-3 py-2 text-sm font-semibold text-slate-100'
    : 'rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-base font-bold text-white'
  return (
    <div className={`grid items-center gap-2 ${compact ? 'sm:grid-cols-[1fr_auto_1fr]' : 'grid-cols-[1fr_auto_1fr]'}`}>
      <div className={teamClass}>
        {playerName(playersById, match.team_a_player_1_id)}
        <span className="mx-1 text-cyan-400">+</span>
        {playerName(playersById, match.team_a_player_2_id)}
      </div>
      <span className={`text-center text-xs font-black uppercase ${compact ? 'text-slate-500' : 'text-cyan-100'}`}>
        {t('common.vs')}
      </span>
      <div className={teamClass}>
        {playerName(playersById, match.team_b_player_1_id)}
        <span className="mx-1 text-cyan-400">+</span>
        {playerName(playersById, match.team_b_player_2_id)}
      </div>
    </div>
  )
}

function ScoreForm({
  match,
  playersById,
  isSaving,
  onSave,
  tone = 'court',
}: {
  match: RotationMatch
  playersById: ReadonlyMap<string, RotationPlayer>
  isSaving: boolean
  onSave: (teamAScore: number, teamBScore: number) => void
  tone?: 'court' | 'edit'
}) {
  const { t } = useTranslation()
  const [teamA, setTeamA] = useState(match.team_a_score?.toString() ?? '')
  const [teamB, setTeamB] = useState(match.team_b_score?.toString() ?? '')
  const [error, setError] = useState<string | null>(null)

  function submit() {
    const a = Number(teamA)
    const b = Number(teamB)
    try {
      validateRotationScore(a, b)
      setError(null)
      onSave(a, b)
    } catch {
      setError(t('rotation.scoreInvalid'))
    }
  }

  return (
    <div className="mt-4">
      <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
        <label className={`text-xs font-bold ${tone === 'court' ? 'text-cyan-50' : 'text-slate-300'}`}>
          {playerName(playersById, match.team_a_player_1_id)} + {playerName(playersById, match.team_a_player_2_id)}
          <input
            type="number"
            min="0"
            inputMode="numeric"
            value={teamA}
            onChange={(event) => setTeamA(event.target.value)}
            className="mt-1 min-h-12 w-full rounded-xl border border-slate-700 bg-[#070a12] px-3 text-center text-xl font-black text-white"
            aria-label={t('rotation.teamAScore')}
          />
        </label>
        <span className={`pb-3 text-sm font-black ${tone === 'court' ? 'text-cyan-100' : 'text-slate-500'}`}>–</span>
        <label className={`text-xs font-bold ${tone === 'court' ? 'text-cyan-50' : 'text-slate-300'}`}>
          {playerName(playersById, match.team_b_player_1_id)} + {playerName(playersById, match.team_b_player_2_id)}
          <input
            type="number"
            min="0"
            inputMode="numeric"
            value={teamB}
            onChange={(event) => setTeamB(event.target.value)}
            className="mt-1 min-h-12 w-full rounded-xl border border-slate-700 bg-[#070a12] px-3 text-center text-xl font-black text-white"
            aria-label={t('rotation.teamBScore')}
          />
        </label>
      </div>
      {error ? <p className={`mt-2 text-xs font-semibold ${tone === 'court' ? 'text-amber-200' : 'text-rose-400'}`}>{error}</p> : null}
      <button
        type="button"
        onClick={submit}
        disabled={isSaving || teamA === '' || teamB === ''}
        className={`mt-3 min-h-11 w-full rounded-xl px-4 py-2 text-sm font-black disabled:opacity-50 ${tone === 'court' ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400' : 'bg-cyan-600 text-white hover:bg-cyan-500'}`}
      >
        {isSaving ? t('rotation.savingScore') : t('rotation.saveScore')}
      </button>
    </div>
  )
}

function StandingsTable({ standings }: { standings: RotationStanding[] }) {
  const { t } = useTranslation()
  const formatDifferential = (value: number) => value > 0 ? `+${value}` : String(value)
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-slate-800 text-xs uppercase tracking-wide text-slate-400">
            <th className="px-2 py-3">#</th>
            <th className="px-2 py-3">{t('rotation.player')}</th>
            <th className="px-2 py-3 text-center">{t('rotation.played')}</th>
            <th className="px-2 py-3 text-center">{t('rotation.points')}</th>
            <th className="px-2 py-3 text-center">{t('rotation.pointDifference')}</th>
          </tr>
        </thead>
        <tbody>
          {standings.map((row) => (
            <tr key={row.playerId} className="border-b border-slate-800/80 last:border-0">
              <td className="px-2 py-3 font-black text-cyan-300">{row.rank}</td>
              <td className="px-2 py-3 font-bold text-slate-100">{row.name}</td>
              <td className="px-2 py-3 text-center text-slate-300">{row.played}</td>
              <td className="px-2 py-3 text-center font-black text-emerald-300">{row.wins}</td>
              <td className={`px-2 py-3 text-center font-black tabular-nums ${row.pointDifferential > 0 ? 'text-emerald-300' : row.pointDifferential < 0 ? 'text-rose-400' : 'text-slate-400'}`}>{formatDifferential(row.pointDifferential)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ConfirmationDialog({
  title,
  message,
  confirmLabel,
  destructive,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  title: string
  message: string
  confirmLabel: string
  destructive?: boolean
  busy: boolean
  error: Error | null
  onCancel: () => void
  onConfirm: () => void
}) {
  const { t } = useTranslation()
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="rotation-confirm-title"
        className="w-full max-w-md rounded-3xl border border-slate-700 bg-[#0d1424] p-6 shadow-2xl"
      >
        <h2 id="rotation-confirm-title" className="text-xl font-black text-white">{title}</h2>
        <p className="mt-3 text-sm leading-6 text-slate-300">{message}</p>
        {error ? <div className="mt-4"><ErrorState message={error.message} /></div> : null}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" disabled={busy} onClick={onCancel} className={secondaryButton}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2 text-sm font-black text-white disabled:opacity-50 ${destructive ? 'bg-rose-600 hover:bg-rose-500' : 'bg-cyan-600 hover:bg-cyan-500'}`}
          >
            {busy ? t('rotation.working') : confirmLabel}
          </button>
        </div>
      </section>
    </div>
  )
}

function ScheduleLoadingOverlay() {
  const { t } = useTranslation()
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div role="status" aria-live="polite" className="w-full max-w-sm rounded-3xl border border-slate-700 bg-[#0d1424] p-7 text-center shadow-2xl">
        <span className="mx-auto block size-12 animate-spin rounded-full border-4 border-slate-700 border-t-cyan-400" aria-hidden="true" />
        <h2 className="mt-5 text-xl font-black text-white">{t('rotation.generationTitle')}</h2>
        <p className="mt-2 text-sm leading-6 text-slate-300">{t('rotation.generationDescription')}</p>
      </div>
    </div>
  )
}

function PlannerSetup({
  isSaving,
  error,
  onCreate,
}: {
  isSaving: boolean
  error: Error | null
  onCreate: (input: {
    name: string
    playerNames: string[]
    matchesPerPlayer: number
    courtCount: number
  }) => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState(t('rotation.defaultEventName'))
  const [playerCount, setPlayerCount] = useState(10)
  const [playerCountInput, setPlayerCountInput] = useState('10')
  const [matchesPerPlayer, setMatchesPerPlayer] = useState(6)
  const [courtCount, setCourtCount] = useState(2)
  const [playerNames, setPlayerNames] = useState(() =>
    Array.from({ length: 10 }, (_, index) => t('rotation.defaultPlayerName', { number: index + 1 })),
  )
  const validation = validateRotationConfiguration(playerCount, matchesPerPlayer, courtCount)
  const validationMessage = validation.code
    ? t(`rotation.validation.${validation.code}`, {
        maximumMatches: Math.max(1, playerCount - 1),
        maximumCourts: Math.max(1, Math.floor(playerCount / 4)),
      })
    : null
  const trimmedNames = playerNames.map((playerName) => playerName.trim())
  const namesValid =
    trimmedNames.every(Boolean) &&
    new Set(trimmedNames.map((playerName) => playerName.toLocaleLowerCase())).size === playerCount
  const playerCountInputValid = playerCountInput === String(playerCount)

  function changePlayerCount(value: number) {
    const nextCount = Math.max(4, Math.min(40, Math.trunc(value || 4)))
    setPlayerCount(nextCount)
    setPlayerCountInput(String(nextCount))
    setPlayerNames((current) =>
      Array.from(
        { length: nextCount },
        (_, index) => current[index] ?? t('rotation.defaultPlayerName', { number: index + 1 }),
      ),
    )
    setCourtCount((current) => Math.min(current, Math.floor(nextCount / 4)))
    setMatchesPerPlayer((current) => Math.min(current, nextCount - 1))
  }

  function editPlayerCount(value: string) {
    setPlayerCountInput(value)
    if (value === '') return
    const parsed = Number(value)
    if (Number.isInteger(parsed) && parsed >= 4 && parsed <= 40) {
      changePlayerCount(parsed)
    }
  }

  return (
    <div className="grid gap-4 sm:gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <section className="rounded-3xl bg-gradient-to-br from-slate-950 via-cyan-950 to-cyan-700 p-5 text-white shadow-xl sm:p-6">
        <p className="text-xs font-black uppercase tracking-[0.22em] text-cyan-200">{t('rotation.setupEyebrow')}</p>
        <h1 className="mt-2 text-2xl font-black tracking-tight sm:mt-3 sm:text-3xl">{t('rotation.title')}</h1>
        <p className="mt-2 text-sm leading-6 text-cyan-100 sm:mt-3">{t('rotation.setupDescription')}</p>
        <div className="mt-4 grid grid-cols-3 gap-2 sm:mt-7">
          <div className="rounded-2xl bg-white/10 p-3 text-center"><p className="text-2xl font-black">{playerCount}</p><p className="text-xs text-cyan-100">{t('rotation.players')}</p></div>
          <div className="rounded-2xl bg-white/10 p-3 text-center"><p className="text-2xl font-black">{matchesPerPlayer}</p><p className="text-xs text-cyan-100">{t('rotation.each')}</p></div>
          <div className="rounded-2xl bg-white/10 p-3 text-center"><p className="text-2xl font-black">{validation.valid ? (playerCount * matchesPerPlayer) / 4 : '—'}</p><p className="text-xs text-cyan-100">{t('rotation.matches')}</p></div>
        </div>
        <p className="mt-4 rounded-2xl border border-cyan-300/20 bg-cyan-950/30 px-4 py-3 text-sm text-cyan-50 sm:mt-5">{t('rotation.noRepeatPromise')}</p>
      </section>

      <form
        className="rounded-3xl border border-slate-700/80 bg-[#0b111e] p-4 pb-24 shadow-xl sm:p-7"
        onSubmit={(event) => {
          event.preventDefault()
          if (validation.valid && playerCountInputValid && namesValid && name.trim()) {
            onCreate({ name: name.trim(), playerNames: trimmedNames, matchesPerPlayer, courtCount })
          }
        }}
      >
        <h2 className="text-xl font-black text-white">{t('rotation.eventSetup')}</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-5 sm:gap-4 lg:grid-cols-4">
          <label className="col-span-2 text-sm font-bold text-slate-200">
            {t('rotation.eventName')}
            <input value={name} onChange={(event) => setName(event.target.value)} className={`${inputClass} mt-1`} maxLength={120} />
          </label>
          <label className="text-sm font-bold text-slate-200">
            {t('rotation.playerCount')}
            <input type="number" min="4" max="40" inputMode="numeric" value={playerCountInput} onFocus={(event) => event.currentTarget.select()} onChange={(event) => editPlayerCount(event.target.value)} onBlur={() => changePlayerCount(Number(playerCountInput))} className={`${inputClass} mt-1`} />
          </label>
          <label className="text-sm font-bold text-slate-200">
            {t('rotation.courtCount')}
            <input type="number" min="1" max={Math.floor(playerCount / 4)} value={courtCount} onChange={(event) => setCourtCount(Number(event.target.value))} className={`${inputClass} mt-1`} />
          </label>
          <label className="col-span-2 text-sm font-bold text-slate-200 sm:col-span-1 lg:col-span-2">
            {t('rotation.matchesEach')}
            <input type="number" min="1" max={playerCount - 1} value={matchesPerPlayer} onChange={(event) => setMatchesPerPlayer(Number(event.target.value))} className={`${inputClass} mt-1`} />
          </label>
        </div>

        {!validation.valid ? (
          <div className="mt-4 rounded-xl border border-amber-400/35 bg-amber-950/45 px-4 py-3 text-sm text-amber-200">
            <p className="font-bold">{validationMessage}</p>
            {validation.suggestedMatchesPerPlayer.length > 0 ? <p className="mt-1">{t('rotation.tryMatches', { values: validation.suggestedMatchesPerPlayer.join(' or ') })}</p> : null}
          </div>
        ) : null}

        <div className="mt-5 sm:mt-6">
          <div className="flex items-end justify-between gap-3">
            <div><h3 className="font-black text-white">{t('rotation.playerNames')}</h3><p className="text-sm text-slate-400">{t('rotation.uniqueNames')}</p></div>
            <span className="rounded-full border border-cyan-400/35 bg-cyan-950/50 px-3 py-1 text-xs font-bold text-cyan-200">{playerCount}</span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:gap-3">
            {playerNames.map((playerName, index) => (
              <label key={index} className="text-xs font-bold text-slate-400">
                {t('rotation.playerNumber', { number: index + 1 })}
                <input value={playerName} maxLength={80} onChange={(event) => setPlayerNames((current) => current.map((value, currentIndex) => currentIndex === index ? event.target.value : value))} className={`${inputClass} mt-1`} />
              </label>
            ))}
          </div>
          {!namesValid ? <p className="mt-3 text-sm font-semibold text-rose-400">{t('rotation.namesError')}</p> : null}
        </div>

        {error ? <div className="mt-5"><ErrorState message={error.message} /></div> : null}
        <div className="fixed inset-x-4 bottom-4 z-30 rounded-2xl border border-slate-700 bg-[#0d1424]/95 p-2 shadow-2xl backdrop-blur sm:static sm:mt-6 sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none">
          <button type="submit" disabled={isSaving || !validation.valid || !playerCountInputValid || !namesValid || !name.trim()} className={`${primaryButton} w-full`}>
            {isSaving ? t('rotation.generating') : t('rotation.generate')}
          </button>
        </div>
      </form>
    </div>
  )
}

function PlannerEvent({
  players,
  matches,
  event,
  connectionStatus,
  onRefresh,
  onRegenerate,
  onReset,
  canManage,
}: {
  players: RotationPlayer[]
  matches: RotationMatch[]
  event: NonNullable<Awaited<ReturnType<typeof fetchRotationSnapshot>>>['event']
  connectionStatus: ReturnType<typeof useRotationRealtime>['status']
  onRefresh: () => Promise<void>
  onRegenerate: () => void
  onReset: () => void
  canManage: boolean
}) {
  const { t } = useTranslation()
  const [mobileSection, setMobileSection] = useState<MobilePlannerSection>('courts')
  const [showAllQueue, setShowAllQueue] = useState(false)
  const [queuePlayerId, setQueuePlayerId] = useState('')
  const playersById = useMemo(() => new Map(players.map((player) => [player.id, player])), [players])
  const standings = useMemo(() => buildRotationStandings(players, matches), [players, matches])
  const podium = getRotationPodium(standings, event.status === 'completed')
  const recommended = useMemo(
    () => recommendRotationMatch(matches, players, event.court_count),
    [event.court_count, matches, players],
  )
  const startableMatchIds = useMemo(
    () => getRotationStartableMatchIds(matches, event.court_count),
    [event.court_count, matches],
  )
  const completed = matches.filter((match) => match.status === 'completed')
  const available = matches.filter((match) => match.status === 'available')
  const playingMatches = matches.filter((match) => match.status === 'playing')
  const plannedRound = getNextRotationPlannedRound(matches, event.court_count)
  const plannedRoundIds = new Set(plannedRound?.matches.map((match) => match.id) ?? [])
  const plannedRestRoundMatchIds = getRotationPlannedRestRoundMatchIds(
    matches,
    event.court_count,
  )
  const plannedRestRound = isRotationPlannedRestRound(matches, event.court_count)
  const customRound =
    playingMatches.length > 0 &&
    playingMatches.some((match) => !plannedRoundIds.has(match.id))
  const waitingForOtherCourt =
    !customRound &&
    playingMatches.length > 0 &&
    Boolean(plannedRound?.matches.some((match) => match.status === 'completed'))
  const lighterRoundInProgress =
    !customRound &&
    playingMatches.length > 0 &&
    Boolean(plannedRound && plannedRound.matches.length < event.court_count) &&
    !plannedRound?.matches.some((match) => match.status === 'available')
  const holdOpenCourts = waitingForOtherCourt || lighterRoundInProgress
  const roundMatchesToStart =
    plannedRound?.matches
      .map((match, index) => ({ match, court: index + 1 }))
      .filter(({ match }) => match.status === 'available') ?? []
  const playerFilteredAvailable = queuePlayerId
    ? available.filter((match) => matchPlayerIds(match).includes(queuePlayerId))
    : available
  const recommendedInFilter = recommended && playerFilteredAvailable.some(
    (match) => match.id === recommended.id,
  )
  const orderedAvailable = recommendedInFilter
    ? [recommended, ...playerFilteredAvailable.filter((match) => match.id !== recommended.id)]
    : playerFilteredAvailable
  const progress = matches.length > 0 ? Math.round((completed.length / matches.length) * 100) : 0
  const emptyCourts = Array.from({ length: event.court_count }, (_, index) => index + 1).filter(
    (court) => !playingMatches.some((match) => match.court_number === court),
  )

  const startRoundMutation = useMutation({
    mutationFn: async (roundStarts: { match: RotationMatch; court: number }[]) => {
      for (const { match, court } of roundStarts) {
        await startRotationMatch(match.id, court, match.revision)
      }
    },
    onSettled: onRefresh,
  })
  const startMutation = useMutation({
    mutationFn: ({ match, court }: { match: RotationMatch; court: number }) =>
      startRotationMatch(match.id, court, match.revision),
    onSuccess: onRefresh,
  })
  const queueMutation = useMutation({
    mutationFn: (match: RotationMatch) => returnRotationMatchToQueue(match.id, match.revision),
    onSuccess: onRefresh,
  })
  const scoreMutation = useMutation({
    mutationFn: ({ match, a, b }: { match: RotationMatch; a: number; b: number }) =>
      saveRotationResult(match.id, a, b, match.revision),
    onSuccess: onRefresh,
  })
  const actionError =
    startRoundMutation.error ?? startMutation.error ?? queueMutation.error ?? scoreMutation.error

  return (
    <div>
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-cyan-950 to-cyan-700 p-5 text-white shadow-xl sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-cyan-400 px-3 py-1 text-xs font-black uppercase tracking-wider text-cyan-950">{event.status === 'completed' ? t('rotation.complete') : t('rotation.live')}</span>
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${connectionStatus === 'connected' ? 'bg-emerald-400/20 text-emerald-100' : 'bg-amber-300/20 text-amber-100'}`}>{t(`rotation.connection.${connectionStatus}`)}</span>
            </div>
            <h1 className="mt-4 text-3xl font-black tracking-tight">{event.name}</h1>
            <p className="mt-1 text-sm text-cyan-100">{t('rotation.eventSummary', { players: players.length, matches: event.matches_per_player, courts: event.court_count })}</p>
          </div>
          {canManage ? <div className="flex flex-wrap gap-2">
            {event.status === 'draft' ? <button type="button" onClick={onRegenerate} className="min-h-10 rounded-xl border border-white/25 px-3 py-2 text-sm font-bold hover:bg-white/10">{t('rotation.regenerate')}</button> : null}
            <button type="button" onClick={onReset} className="min-h-10 rounded-xl border border-red-200/40 bg-red-500/15 px-3 py-2 text-sm font-bold text-red-50 hover:bg-red-500/25">{t('rotation.reset')}</button>
          </div> : null}
        </div>
        <div className="mt-6 flex items-center justify-between text-xs font-bold text-cyan-50"><span>{t('rotation.progress')}</span><span>{completed.length}/{matches.length}</span></div>
        <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-cyan-300 transition-[width]" style={{ width: `${progress}%` }} /></div>
      </section>

      {actionError ? <div className="mt-5"><ErrorState message={(actionError as Error).message} /></div> : null}

      {event.status === 'completed' ? (
        <section className="mt-6 rounded-3xl border border-amber-400/35 bg-gradient-to-br from-amber-950/45 via-[#18130a] to-amber-950/35 p-6 text-center shadow-lg">
          <p className="text-4xl" aria-hidden="true">🏆</p>
          <h2 className="mt-2 text-2xl font-black text-amber-200">{t('rotation.finalPodium')}</h2>
          <div className="mx-auto mt-5 grid max-w-2xl gap-3 sm:grid-cols-3">
            {podium.map((row, index) => (
              <div key={row.playerId} className={`rounded-2xl border bg-[#0b111e] p-4 shadow-md ${index === 0 ? 'border-amber-400/60 sm:-translate-y-2' : 'border-slate-700/80'}`}>
                <p className="text-2xl">{['🥇', '🥈', '🥉'][index]}</p><p className="mt-1 font-black text-white">{row.name}</p><p className="text-sm text-slate-400">{t('rotation.pointRecord', { points: row.wins, played: row.played })}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <nav className="sticky top-2 z-20 mt-4 grid grid-cols-3 gap-1 rounded-2xl border border-slate-700/80 bg-[#0d1424]/95 p-1.5 shadow-xl backdrop-blur xl:hidden" role="tablist" aria-label={t('rotation.mobileSections')}>
        {([
          ['courts', t('rotation.courtsTab')],
          ['queue', t('rotation.queueTab')],
          ['standings', t('rotation.standingsTab')],
        ] as const).map(([section, label]) => (
          <button
            key={section}
            type="button"
            role="tab"
            aria-selected={mobileSection === section}
            onClick={() => setMobileSection(section)}
            className={`min-h-11 rounded-xl px-2 py-2 text-sm font-black transition ${mobileSection === section ? 'bg-cyan-600 text-white shadow-sm' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}
          >
            {label}{section === 'queue' ? <span className={`ml-1 rounded-full px-1.5 py-0.5 text-xs ${mobileSection === section ? 'bg-white/20' : 'bg-slate-800 text-cyan-300'}`}>{available.length}</span> : null}
          </button>
        ))}
      </nav>

      <div className="mt-4 grid gap-6 sm:mt-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="min-w-0 space-y-6">
          <section className={mobileSection === 'courts' ? 'block' : 'hidden xl:block'} role="tabpanel">
            <div className="mb-3 flex items-end justify-between"><div><p className="text-xs font-black uppercase tracking-wider text-cyan-300">{t('rotation.courtsEyebrow')}</p><h2 className="text-xl font-black text-white">{t('rotation.courts')}</h2></div><span className="text-sm text-slate-400">{t('rotation.flexibleHint')}</span></div>
            <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-cyan-400/25 bg-cyan-950/25 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 flex-1">
                <p className="font-black text-white">
                  {customRound
                    ? t('rotation.customRound')
                    : plannedRound
                      ? t('rotation.roundLabel', { number: plannedRound.roundNumber })
                      : t('rotation.allRoundsComplete')}
                </p>
                <p className="mt-1 text-sm text-cyan-200/90">
                  {customRound
                    ? t('rotation.customRoundHint')
                    : lighterRoundInProgress
                      ? t('rotation.lighterRoundInProgress')
                      : waitingForOtherCourt
                      ? t('rotation.waitingForOtherCourt')
                      : playingMatches.length > 0
                        ? t('rotation.roundInProgress')
                        : plannedRound
                          ? t('rotation.roundReady')
                          : t('rotation.noMatchesWaiting')}
                </p>
                {plannedRound && !customRound ? (
                  <div className="mt-3 grid gap-2 md:grid-cols-2">
                    {plannedRound.matches.map((match, index) => (
                      <div key={match.id} className="rounded-xl border border-slate-700/80 bg-[#0b111e] p-3">
                        <p className="mb-2 text-xs font-black uppercase tracking-wide text-cyan-300">
                          {t('rotation.court', { number: index + 1 })}
                          <span className="mx-1 text-slate-600">·</span>
                          {t('rotation.matchNumber', { number: match.sequence_number })}
                        </p>
                        <MatchTeams match={match} playersById={playersById} compact />
                      </div>
                    ))}
                  </div>
                ) : null}
                {plannedRound ? <p className="mt-1 text-xs font-semibold text-cyan-300/80">{t('rotation.manualOrderHint')}</p> : null}
              </div>
              {canManage && playingMatches.length === 0 && roundMatchesToStart.length > 0 ? (
                <button
                  type="button"
                  disabled={
                    startRoundMutation.isPending ||
                    startMutation.isPending ||
                    connectionStatus === 'offline' ||
                    roundMatchesToStart.length > emptyCourts.length ||
                    (!plannedRestRound &&
                      roundMatchesToStart.some(({ match }) => !startableMatchIds.has(match.id)))
                  }
                  onClick={() => startRoundMutation.mutate(roundMatchesToStart)}
                  className={`${primaryButton} shrink-0`}
                >
                  {startRoundMutation.isPending ? t('rotation.startingRound') : t('rotation.startRound')}
                </button>
              ) : null}
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              {Array.from({ length: event.court_count }, (_, index) => index + 1).map((court) => {
                const playing = matches.find((match) => match.status === 'playing' && match.court_number === court)
                const plannedCourtMatch = customRound ? null : plannedRound?.matches[court - 1]
                const courtRecommendation = holdOpenCourts
                  ? null
                  : plannedCourtMatch?.status === 'available'
                    ? plannedCourtMatch
                    : recommended
                return (
                  <article key={court} className={`min-h-64 rounded-3xl p-5 shadow-md ${playing ? 'border border-cyan-400/35 bg-gradient-to-br from-[#0c2638] to-[#0a1a29]' : 'border-2 border-dashed border-slate-700 bg-[#0b111e]/70'}`}>
                    <div className="flex items-center justify-between"><h3 className={`text-sm font-black uppercase tracking-wider ${playing ? 'text-cyan-200' : 'text-cyan-300'}`}>{t('rotation.court', { number: court })}</h3>{playing ? <span className="rounded-full bg-rose-600 px-2.5 py-1 text-xs font-black text-white">{t('rotation.playing')}</span> : null}</div>
                    {playing ? <><div className="mt-4"><MatchTeams match={playing} playersById={playersById} /></div>{canManage ? <><ScoreForm match={playing} playersById={playersById} isSaving={scoreMutation.isPending} onSave={(a, b) => scoreMutation.mutate({ match: playing, a, b })} /><button type="button" disabled={queueMutation.isPending} onClick={() => queueMutation.mutate(playing)} className="mt-2 min-h-10 w-full text-xs font-bold text-cyan-200 underline underline-offset-4 disabled:opacity-50">{t('rotation.returnQueue')}</button></> : null}</> : courtRecommendation ? <><p className="mt-5 text-xs font-bold uppercase tracking-wide text-cyan-300">{t('rotation.recommended')}</p><div className="mt-2"><MatchTeams match={courtRecommendation} playersById={playersById} compact /></div>{canManage ? <button type="button" disabled={startMutation.isPending || startRoundMutation.isPending || connectionStatus === 'offline'} onClick={() => startMutation.mutate({ match: courtRecommendation, court })} className={`${primaryButton} mt-5 w-full`}>{t('rotation.startMatch')}</button> : null}</> : <div className="flex min-h-48 items-center justify-center text-center text-sm text-slate-400">{lighterRoundInProgress ? t('rotation.restCourt') : available.length > 0 ? t('rotation.waitingPlayers') : t('rotation.noMatchesWaiting')}</div>}
                  </article>
                )
              })}
            </div>
          </section>

          <section className={`${mobileSection === 'queue' ? 'block' : 'hidden xl:block'} rounded-3xl border border-slate-700/80 bg-[#0b111e] p-4 shadow-md sm:p-5`} role="tabpanel">
            <div className="flex items-end justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-wider text-cyan-300">{t('rotation.queueEyebrow')}</p><h2 className="text-xl font-black text-white">{t('rotation.waitingMatches')}</h2></div><span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-bold text-slate-300">{playerFilteredAvailable.length}</span></div>
            <PlayerQueueFilter
              players={players}
              value={queuePlayerId}
              onChange={setQueuePlayerId}
            />
            <div className="mt-4 space-y-3">
              {available.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">{t('rotation.queueEmpty')}</p> : orderedAvailable.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">{t('rotation.noPlayerMatches')}</p> : orderedAvailable.map((match, index) => {
                const blocked = matchPlayerIds(match).some((id) => matches.some((active) => active.status === 'playing' && matchPlayerIds(active).includes(id)))
                const strandsCourt =
                  !blocked &&
                  !startableMatchIds.has(match.id) &&
                  !plannedRestRoundMatchIds.has(match.id)
                return <article key={match.id} className={`${index >= 3 && !showAllQueue && !queuePlayerId ? 'hidden xl:block' : 'block'} rounded-2xl border p-4 ${recommended?.id === match.id ? 'border-cyan-400/45 bg-cyan-950/30' : 'border-slate-800 bg-[#070a12]/80'}`}><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-black text-slate-400">{t('rotation.matchNumber', { number: match.sequence_number })}</span>{recommended?.id === match.id ? <span className="rounded-full bg-cyan-600 px-2.5 py-1 text-xs font-black text-white">{t('rotation.bestNext')}</span> : null}</div><div className="mt-2"><MatchTeams match={match} playersById={playersById} compact /></div>{canManage ? <div className="mt-3 flex flex-wrap gap-2">{emptyCourts.map((court) => <button key={court} type="button" disabled={blocked || strandsCourt || startMutation.isPending || startRoundMutation.isPending || connectionStatus === 'offline'} onClick={() => startMutation.mutate({ match, court })} className={secondaryButton}>{t('rotation.startCourt', { number: court })}</button>)}</div> : null}{blocked ? <p className="mt-2 text-xs font-semibold text-amber-300">{t('rotation.playersBusy')}</p> : strandsCourt ? <p className="mt-2 text-xs font-semibold text-amber-300">{t('rotation.blocksOtherCourts')}</p> : null}</article>
              })}
              {!queuePlayerId && available.length > 3 ? <button type="button" onClick={() => setShowAllQueue((current) => !current)} className={`${secondaryButton} w-full xl:hidden`}>{showAllQueue ? t('rotation.showFewerMatches') : t('rotation.showAllMatches', { count: available.length })}</button> : null}
            </div>
          </section>

          {completed.length > 0 ? <details className={`${mobileSection === 'queue' ? 'block' : 'hidden xl:block'} rounded-3xl border border-slate-700/80 bg-[#0b111e] p-5 shadow-md`}><summary className="cursor-pointer text-lg font-black text-white">{t('rotation.completedMatches', { count: completed.length })}</summary><div className="mt-4 space-y-3">{completed.slice().reverse().map((match) => <article key={match.id} className="rounded-2xl border border-slate-800 bg-[#070a12]/80 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-bold text-slate-400">{t('rotation.matchNumber', { number: match.sequence_number })}</span><span className="text-lg font-black text-white">{match.team_a_score}–{match.team_b_score}</span></div><div className="mt-2"><MatchTeams match={match} playersById={playersById} compact /></div>{canManage ? <ScoreForm key={`${match.id}-${match.revision}`} match={match} playersById={playersById} isSaving={scoreMutation.isPending} onSave={(a, b) => scoreMutation.mutate({ match, a, b })} tone="edit" /> : null}</article>)}</div></details> : null}
        </div>

        <aside className={`${mobileSection === 'standings' ? 'block' : 'hidden xl:block'} min-w-0 xl:sticky xl:top-5 xl:self-start`} role="tabpanel">
          <section className="rounded-3xl border border-slate-700/80 bg-[#0b111e] p-5 shadow-md">
            <p className="text-xs font-black uppercase tracking-wider text-cyan-300">{event.status === 'completed' ? t('rotation.final') : t('rotation.provisional')}</p>
            <h2 className="mt-1 text-xl font-black text-white">{t('rotation.standings')}</h2>
            <p className="mt-1 text-sm leading-5 text-slate-400">{t('rotation.rankingNote')}</p>
            <div className="mt-4"><StandingsTable standings={standings} /></div>
          </section>
        </aside>
      </div>
    </div>
  )
}

export function MatchPlannerPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { isAdmin } = useAuth()
  const { league, leaguePath } = useLeague()
  const { selectedSeason, isSelectedSeasonActive } = useSeason()
  const seasonId = selectedSeason?.id
  const queryKey = useMemo(() => rotationSnapshotQueryKey(seasonId), [seasonId])
  const canManage = isAdmin && league.status === 'active' && isSelectedSeasonActive
  const [pendingAction, setPendingAction] = useState<'regenerate' | 'reset' | null>(null)
  const snapshotQuery = useQuery({ queryKey, queryFn: () => fetchRotationSnapshot(seasonId!), enabled: Boolean(seasonId) })
  const refreshSnapshot = useMemo(
    () =>
      createRefreshCoordinator(() =>
        queryClient.refetchQueries(
          { queryKey, type: 'active' },
          { cancelRefetch: true },
        ),
      ),
    [queryClient, queryKey],
  )
  const connection = useRotationRealtime(seasonId, snapshotQuery.data?.event.id, refreshSnapshot)
  const createMutation = useMutation({
    mutationFn: async (input: { name: string; playerNames: string[]; matchesPerPlayer: number; courtCount: number }) => {
      await waitForLoadingPaint()
      const seed = newSeed()
      const schedule = generateRotationSchedule(sourcePlayerIds(input.playerNames.length), input.matchesPerPlayer, input.courtCount, seed)
      return replaceRotationEvent({ ...input, seasonId: seasonId!, seed, schedule })
    },
    onSuccess: async () => {
      const savedSnapshot = await fetchRotationSnapshot(seasonId!)
      queryClient.setQueryData(queryKey, savedSnapshot)
    },
  })
  const resetMutation = useMutation({
    mutationFn: resetRotationEvent,
    onSuccess: () => queryClient.setQueryData(queryKey, null),
  })

  const snapshot = snapshotQuery.data
  function regenerate() {
    if (!snapshot) return
    createMutation.mutate({
      name: snapshot.event.name,
      playerNames: snapshot.players.map((player) => player.name),
      matchesPerPlayer: snapshot.event.matches_per_player,
      courtCount: snapshot.event.court_count,
    }, { onSuccess: () => setPendingAction(null) })
  }
  function reset() {
    if (!snapshot) return
    resetMutation.mutate(snapshot.event.id, { onSuccess: () => setPendingAction(null) })
  }

  return (
    <div className="min-h-dvh bg-[#070a12] bg-[radial-gradient(ellipse_at_top_right,_rgba(6,182,212,0.14),_transparent_58%)] text-slate-100">
      <header className="border-b border-slate-800 bg-[#090e1b]/92 backdrop-blur">
        <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <Link to={leaguePath()} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-black text-cyan-300 hover:bg-slate-800 hover:text-cyan-200"><span aria-hidden="true">←</span>{t('rotation.backToLeague')}</Link>
          <LanguageSwitcher />
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <SetupBanner />
        {snapshotQuery.isLoading ? <LoadingState /> : snapshotQuery.error ? <ErrorState message={(snapshotQuery.error as Error).message} /> : snapshot ? <PlannerEvent event={snapshot.event} players={snapshot.players} matches={snapshot.matches} connectionStatus={connection.status} onRefresh={refreshSnapshot} onRegenerate={() => setPendingAction('regenerate')} onReset={() => setPendingAction('reset')} canManage={canManage} /> : canManage ? <PlannerSetup isSaving={createMutation.isPending} error={createMutation.error as Error | null} onCreate={(input) => createMutation.mutate(input)} /> : <p className="rounded-2xl border border-slate-700/80 bg-[#0b111e] p-6 text-sm text-slate-300">{t('rotation.adminRequired')}</p>}
        {resetMutation.error ? <div className="mt-5"><ErrorState message={(resetMutation.error as Error).message} /></div> : null}
      </main>
      {canManage && pendingAction ? (
        <ConfirmationDialog
          title={t(`rotation.${pendingAction}Title`)}
          message={t(`rotation.${pendingAction}Confirm`)}
          confirmLabel={t(`rotation.confirm${pendingAction === 'reset' ? 'Reset' : 'Regenerate'}`)}
          destructive={pendingAction === 'reset'}
          busy={pendingAction === 'reset' ? resetMutation.isPending : createMutation.isPending}
          error={(pendingAction === 'reset' ? resetMutation.error : createMutation.error) as Error | null}
          onCancel={() => setPendingAction(null)}
          onConfirm={pendingAction === 'reset' ? reset : regenerate}
        />
      ) : null}
      {createMutation.isPending && pendingAction !== 'regenerate' ? <ScheduleLoadingOverlay /> : null}
    </div>
  )
}
