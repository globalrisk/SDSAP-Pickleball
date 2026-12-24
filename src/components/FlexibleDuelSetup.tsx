import { FixtureProgress } from './FixtureProgress'
import { usesRanked } from '../lib/ranked'
import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { fetchFlexibleDuelContext, saveFlexibleDuelPlan } from '../lib/leagueTeamDuelApi'
import { FLEXIBLE_DUEL_VERSION, duelPlanMatchesInput, hasUniqueDuelMatchups, isCurrentDuelPlan, isDuelRatingDifferenceAllowed, isFlexibleDuelSquadSize, validateDuelSettings, type DuelGenerationSettings, type DuelSearchInput, type FlexibleDuelPlan } from '../lib/flexibleDuel'
import type { MatchWithTeams, Season, TeamWithPlayers } from '../types'
import { SeasonForecastSummary } from './SeasonForecastSummary'
import { SeasonMatchDeletion } from './SeasonMatchDeletion'
import { LeagueDuelTeamNameForm } from './LeagueDuelTeamNameForm'
import { TeamColorField } from './TeamColorField'
import { DEFAULT_TEAM_COLORS } from '../lib/teamColors'
import { ErrorState } from './Layout'
import { teamWinProbability } from '../lib/ratings'
import type { PoolPlayer } from '../types'
import { createDuelFeasibilityState, findFeasibleDuelSquads } from '../lib/fastDuelSearch'
import { compareDuelOptions, decodeFastDuelSplit } from '../lib/fastDuel'
import { requestDuelBalance, requestFastDuel, type DuelBalanceResult, type DuelPreview, type DuelSearchProgress } from '../lib/fastDuelApi'
import { Button, ButtonLink } from './ui'

const inputClass =
  'mt-1 block min-h-11 w-full rounded-xl border border-[#64748B] bg-[#0B1422] px-3 text-base text-[#F8FAFC] outline-none focus-visible:border-[#34D399] focus-visible:ring-2 focus-visible:ring-[#34D399]/35 sm:text-sm'
const recommendedSettings: DuelGenerationSettings = {
  maxPartnerMeetings: 2,
  maxOpponentMeetings: 3,
  maxRatingDifference: null,
  maxMatchProbability: .65,
}

export function FlexibleDuelSetup({ season, rosterIds, teams, fixtures, hasFixtures, editable }: {
  season: Season; rosterIds: string[]; teams: TeamWithPlayers[]; fixtures: MatchWithTeams[] | undefined; hasFixtures: boolean; editable: boolean
}) {
  const { t } = useTranslation(), { league, leaguePath } = useLeague(), client = useQueryClient()
  const saved = season.duel_draft_plan
  const [squadProgress, setSquadProgress] = useState<DuelSearchProgress>()
  const feasibility = useRef(createDuelFeasibilityState())
  const abort = useRef<AbortController | null>(null)
  const orderedTeams = saved ? saved.squads.map(s => teams.find(team => team.players.some(p => p.pool_player_id === s[0]))) : teams
  const gamesPerFixture = (hasFixtures ? saved?.settings.gamesPerFixture : league.duel_games_per_fixture) ?? 1
  const [draftSettings, setSettings] = useState<DuelGenerationSettings>({ ...recommendedSettings, ...saved?.settings, maxMatchProbability: saved?.settings.maxMatchProbability ?? recommendedSettings.maxMatchProbability, maxRatingDifference: saved?.settings.maxRatingDifference ?? null })
  const settings: DuelGenerationSettings = { ...draftSettings, gamesPerFixture: gamesPerFixture === 2 ? 2 : undefined }
  const [names, setNames] = useState<[string, string]>([orderedTeams[0]?.name ?? t('leagueDuel.squadA'), orderedTeams[1]?.name ?? t('leagueDuel.squadB')])
  const named = useRef(teams.length > 0)
  const [colorDraft, setColors] = useState<[string, string] | null>(null)
  const colors: [string, string] = colorDraft ?? [orderedTeams[0]?.color ?? DEFAULT_TEAM_COLORS[0], orderedTeams[1]?.color ?? DEFAULT_TEAM_COLORS[1]]
  useEffect(() => { if (!named.current && orderedTeams[0] && orderedTeams[1]) { named.current = true; setNames([orderedTeams[0].name, orderedTeams[1].name]) } }, [orderedTeams])
  const [preview, setPreview] = useState<DuelPreview>()
  const [livePreview, setLivePreview] = useState<DuelPreview>()
  const [balance, setBalance] = useState<DuelBalanceResult>()
  const [alternativeBalance, setAlternativeBalance] = useState(false)
  const [refining, setRefining] = useState(false)
  const [balanceCap, setBalanceCap] = useState<number | null>(null)
  const [checkingBalance, setCheckingBalance] = useState(false)
  const previewCache = useRef(new Map<string, DuelPreview>())
  const refineAttempt = useRef(0)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('')
  const feedbackRef = useRef<HTMLDivElement>(null)
  const [elapsed, setElapsed] = useState(0)
  const [hash, setHash] = useState(season.duel_draft_plan_hash ?? null)
  const requestId = useRef(0), activeKey = useRef(''), seenSplits = useRef<string[]>([])
  const context = useQuery({ queryKey: ['flexible-duel-context', season.id, [...rosterIds].sort().join(':')], queryFn: () => fetchFlexibleDuelContext(league.id, season.id), enabled: editable && !hasFixtures && isFlexibleDuelSquadSize(rosterIds.length / 2), staleTime: 0 })
  const actualCount = context.data?.rosterIds.length ?? rosterIds.length, size = actualCount / 2, validSize = isFlexibleDuelSquadSize(size)
  let invalidLimits = false
  if (validSize) { try { validateDuelSettings(size, settings) } catch { invalidLimits = true } }
  const inputKey = context.data ? JSON.stringify([FLEXIBLE_DUEL_VERSION, context.data.key, settings]) : ''
  const input: DuelSearchInput | undefined = context.data ? { pool: context.data.pool, settings, inputKey, partnerHistory: context.data.partnerHistory.map(s => [...s]) } : undefined
  const currentPreview = activeKey.current === inputKey ? livePreview ?? preview : undefined
  const split = currentPreview?.split, selected = currentPreview?.option
  const stop = () => {
    abort.current?.abort()
    abort.current = null
    requestId.current++
    setBusy(false)
    setCheckingBalance(false)
    setRefining(false)
    setLivePreview(undefined)
  }
  function remember(key: string, value: DuelPreview) {
    const cache = previewCache.current
    cache.delete(key)
    cache.set(key, value)
    if (cache.size > 8) cache.delete(cache.keys().next().value!)
  }
  function accept(value: DuelPreview) {
    remember(inputKey, value)
    setPreview(value)
    seenSplits.current = [...new Set([...seenSplits.current, value.split.id])]
  }
  useEffect(() => () => { abort.current?.abort() }, [])
  useEffect(() => {
    if (!inputKey || activeKey.current === inputKey) return
    stop(); feasibility.current = createDuelFeasibilityState(); setSquadProgress(undefined); activeKey.current = inputKey; seenSplits.current = []; setPreview(undefined); setNotice(''); setError('')
    setBalance(undefined); setAlternativeBalance(false); setBalanceCap(null); refineAttempt.current = 0
    const cached = previewCache.current.get(inputKey)
    if (cached) {
      setPreview(cached)
      seenSplits.current = [cached.split.id]
    } else if (input && saved && isCurrentDuelPlan(saved) && duelPlanMatchesInput(saved, context.data!.key, settings) && hasUniqueDuelMatchups(saved.option.games) && isDuelRatingDifferenceAllowed(input.pool, saved.option.games, settings.maxRatingDifference)) {
      try {
        const restoredSplit = decodeFastDuelSplit(input, saved.squads)
        seenSplits.current = [restoredSplit.id]
        setPreview({ split: restoredSplit, option: saved.option })
      } catch { setNotice('refreshDraft') }
    } else if (saved && !isCurrentDuelPlan(saved)) {
      setNotice('refreshDraft')
    }
  // Snapshot changes invalidate results; background fetches of identical data do not.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputKey])
  useEffect(() => { if (!busy) return; const started = Date.now(); setElapsed(0); const timer = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000); return () => clearInterval(timer) }, [busy])
  async function fastSearch(refine = false) {
    if (!input || !context.data || (refine && (!preview || preview.option.solver?.status === 'OPTIMAL'))) return
    stop(); const controller = new AbortController(); abort.current = controller
    const id = ++requestId.current
    persist.reset(); setBusy(true); setRefining(refine); setError(''); setNotice(''); setSquadProgress(undefined); setBalance(undefined)
    try {
      // The solver reloads and verifies the roster and rating snapshot before
      // searching. Saving separately checks the full draft context again.
      const requestContext = { leagueId: league.id, seasonId: season.id, revision: context.data.revision, fingerprint: context.data.fingerprint }
      const comparison = (candidate: DuelPreview) => preview ? compareDuelOptions(input, candidate.option, preview.option) : -1
      const onProgress = (progress: DuelSearchProgress) => { if (id === requestId.current) setSquadProgress(progress) }
      const onPreview = (candidate: DuelPreview) => {
        if (id === requestId.current && (!refine || comparison(candidate) < 0)) setLivePreview(candidate)
      }
      const result = refine
        ? await requestFastDuel(input, requestContext, { currentSplitId: preview!.split.id, refine: true, seenSplitIds: [], skipSplitIds: [],
          attempt: Math.min(++refineAttempt.current, 6) }, controller.signal, onProgress, onPreview)
        : await findFeasibleDuelSquads(input, requestContext, { seen: seenSplits.current, current: preview?.split.id },
          feasibility.current, controller.signal, onProgress, onPreview)
      if (id !== requestId.current) return
      setBusy(false)
      setRefining(false)
      setLivePreview(undefined)
      setBalance(result.balance)
      if (result.preview && (!refine || comparison(result.preview) < 0)) {
        accept(result.preview)
        setNotice(refine ? 'improvedSchedule' : 'conditionsMet')
      } else if (refine) {
        const previous = preview!
        const solver = result.preview?.option.solver
        if (result.preview && comparison(result.preview) === 0 && solver?.status === 'OPTIMAL') {
          accept({ ...previous, option: { ...previous.option, solver } })
          setNotice('optimalSchedule')
        } else {
          setNotice('noImprovement')
        }
      } else {
        setSquadProgress({ phase: 'optimizing', checked: result.provenInfeasibleSplitIds.length, total: result.totalSplits })
        if (split) setNotice(result.status === 'INFEASIBLE' ? 'noAlternative' : 'shuffleLimited')
        else setNotice(result.status === 'INFEASIBLE' ? 'noValid' : 'rosterLimited')
      }
    } catch (error) {
      if (id !== requestId.current || controller.signal.aborted) return
      const code = error instanceof Error ? error.message : 'SOLVER_FAILED'
      setError(t('flexibleDuel.fastErrors.' + code, { defaultValue: t('flexibleDuel.fastErrors.SOLVER_FAILED') })); setBusy(false); setRefining(false); setLivePreview(undefined)
      if (code === 'DUEL_STALE_DRAFT' || code === 'SOLVER_SEASON_HAS_MATCHES') {
        previewCache.current.clear(); setPreview(undefined); seenSplits.current = []; feasibility.current = createDuelFeasibilityState()
        void context.refetch()
      }
    } finally {
      if (id === requestId.current) abort.current = null
    }
  }
  async function checkBalance(alternative = false) {
    if (!input || !context.data || (alternative && !preview)) return
    stop()
    const controller = new AbortController()
    abort.current = controller
    const id = ++requestId.current
    persist.reset()
    setNotice(''); setBusy(true); setCheckingBalance(true); setAlternativeBalance(alternative); setBalanceCap(null); setBalance(undefined); setError('')
    try {
      const fresh = await fetchFlexibleDuelContext(league.id, season.id)
      if (id !== requestId.current) return
      if (fresh.key !== context.data.key) throw new Error('DUEL_STALE_DRAFT')
      const result = await requestDuelBalance(input,
        { leagueId: league.id, seasonId: season.id, revision: fresh.revision, fingerprint: fresh.fingerprint },
        controller.signal, cap => { if (id === requestId.current) setBalanceCap(cap) }, alternative ? preview?.split.id : undefined)
      if (id === requestId.current) setBalance(result)
    } catch (cause) {
      if (id !== requestId.current || controller.signal.aborted) return
      const code = cause instanceof Error ? cause.message : 'SOLVER_FAILED'
      setError(t('flexibleDuel.fastErrors.' + code, { defaultValue: t('flexibleDuel.fastErrors.SOLVER_FAILED') }))
      if (code === 'DUEL_STALE_DRAFT' || code === 'SOLVER_SEASON_HAS_MATCHES') {
        previewCache.current.clear(); setPreview(undefined); void context.refetch()
      }
    } finally {
      if (id === requestId.current) {
        abort.current = null
        setBusy(false)
        setCheckingBalance(false)
      }
    }
  }

  function useRecommendedLimit() {
    if (!context.data || !balance?.preview || balance.cap === null || activeKey.current !== inputKey) return
    const nextSettings = { ...settings, maxMatchProbability: balance.cap }
    remember(JSON.stringify([FLEXIBLE_DUEL_VERSION, context.data.key, nextSettings]), balance.preview)
    setSettings(draft => ({ ...draft, maxMatchProbability: balance.cap! }))
    if (settings.maxMatchProbability === balance.cap) accept(balance.preview)
    setNotice('conditionsMet')
    setBalance(undefined)
  }

  const persist = useMutation({
    mutationFn: async (generate: boolean) => {
      if (!input || !context.data || !split || !selected || busy || context.isFetching || context.isError) throw new Error(t('flexibleDuel.selectFirst'))
      const fresh = await fetchFlexibleDuelContext(league.id, season.id)
      if (fresh.key !== context.data.key) { previewCache.current.clear(); setPreview(undefined); void context.refetch(); throw new Error(t('flexibleDuel.stale')) }
      const plan: FlexibleDuelPlan = { version: FLEXIBLE_DUEL_VERSION, inputKey, splitId: split.id, settings, squads: split.squads, option: selected, engine: 'cp-sat' }
      return saveFlexibleDuelPlan(season.id, plan, names, fresh.revision, fresh.fingerprint, hash, generate, colors)
    },
    onSuccess: async result => { setHash(result.hash); setNotice(result.count ? 'generated' : 'saved'); await Promise.all(['teams', 'teams-with-players', 'matches', 'seasons', 'assigned-pool-players'].map(key => client.invalidateQueries({ queryKey: [key] }))) },
    onError: () => { void context.refetch(); void client.invalidateQueries({ queryKey: ['seasons'] }); void client.invalidateQueries({ queryKey: ['leagues'] }) },
  })
  useEffect(() => { setHash(season.duel_draft_plan_hash ?? null) }, [season.duel_draft_plan_hash])
  const pool = new Map((context.data?.pool ?? []).map(p => [p.id, p])), playerName = (id: string) => pool.get(id)?.name ?? teams.flatMap(t => t.players).find(p => p.pool_player_id === id)?.name ?? id
  const metrics = selected?.metrics
  const hardest = metrics ? [...metrics.players].sort((a, b) => b.below40 - a.below40 || b.disadvantage - a.disadvantage)[0] : undefined
  const partnerCounts = metrics?.players.map(player => player.partners) ?? []
  const minPartners = Math.min(...partnerCounts), maxPartners = Math.max(...partnerCounts)
  const disabled = invalidLimits || busy || context.isFetching || context.isError || !selected || persist.isPending || names.some(n => !n.trim())
  const isOptimized = preview?.option.solver?.status === 'OPTIMAL'
  const noAlternative = notice === 'noAlternative'
  const noScheduleNotice = notice === 'noValid' || notice === 'rosterLimited' ? notice : ''
  const feedbackError = persist.error?.message ?? error
  useEffect(() => {
    if (!noScheduleNotice && !feedbackError) return
    // A finished search can leave a mobile user looking at the squad lists.
    // Focus and reveal the explanation instead of leaving an empty options area.
    feedbackRef.current?.focus({ preventScroll: true })
    feedbackRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
  }, [noScheduleNotice, feedbackError])
  const recommended = settings.maxPartnerMeetings === recommendedSettings.maxPartnerMeetings
    && settings.maxOpponentMeetings === recommendedSettings.maxOpponentMeetings
    && settings.maxRatingDifference === recommendedSettings.maxRatingDifference
    && settings.maxMatchProbability === recommendedSettings.maxMatchProbability
  const limitSummary = {
    partner: settings.maxPartnerMeetings ?? t('flexibleDuel.noLimit'),
    opponent: settings.maxOpponentMeetings ?? t('flexibleDuel.noLimit'),
    gap: settings.maxRatingDifference ?? t('flexibleDuel.noLimit'),
    max: Number.isFinite(settings.maxMatchProbability) ? Math.round(settings.maxMatchProbability! * 10000) / 100 : '—',
    min: Number.isFinite(settings.maxMatchProbability) ? Math.round((1 - settings.maxMatchProbability!) * 10000) / 100 : '—',
  }

  return <section className="mb-8 space-y-4 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5 text-[#F8FAFC] shadow-md">
    <h2 className="ds-section-title text-[#F8FAFC]">{t('leagueDuel.title')}</h2>
    <p className="text-sm text-[#B6C2D4]">{t(gamesPerFixture === 2 ? 'flexibleDuel.twoGameFormat' : 'flexibleDuel.rules')}</p>
    {hasFixtures ? <>
      <p className="font-semibold text-[#34D399]">{t('leagueDuel.frozen')}</p>
      <p className="text-sm text-[#B6C2D4]">{t('flexibleDuel.followUpsBeforeFixtures')}</p>
      <div className="grid gap-4 sm:grid-cols-2">{teams.map(team => <div key={team.id} className="rounded-2xl border border-[#2B3D58] border-t-2 bg-[#0B1422] p-3.5" style={{ borderTopColor: team.color }}><h3 className="flex items-center gap-2 font-bold text-[#F8FAFC]"><span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/25" style={{ backgroundColor: team.color }} />{team.name}</h3>{editable ? <LeagueDuelTeamNameForm team={team} disabled={persist.isPending} /> : null}<ul className="mt-2.5 space-y-1 text-sm text-[#F8FAFC]">{team.players.map(p => <li key={p.id}>{p.name}</li>)}</ul></div>)}</div>
      {saved ? <div className="space-y-1 rounded-xl border border-[#2B3D58] bg-[#0B1422] p-3.5 text-sm text-[#B6C2D4]"><p>{t('flexibleDuel.savedLimits', { partner: saved.settings.maxPartnerMeetings ?? t('flexibleDuel.noLimit'), opponent: saved.settings.maxOpponentMeetings ?? t('flexibleDuel.noLimit'), gap: saved.settings.maxRatingDifference ?? t('flexibleDuel.noLimit') })}</p>{saved.settings.maxMatchProbability !== undefined ? <p>{t('flexibleDuel.matchProbabilityHelp', { max: Math.round(saved.settings.maxMatchProbability * 10000) / 100, min: Math.round((1 - saved.settings.maxMatchProbability) * 10000) / 100 })}</p> : null}</div> : null}
      {editable && fixtures?.length ? <SeasonMatchDeletion season={season} fixtures={fixtures} busy={persist.isPending} onCleared={() => { stop(); previewCache.current.clear(); setPreview(undefined); setHash(null) }} /> : null}
      <ButtonLink to={leaguePath('/matches')} variant="secondary">{t('leagueDuel.viewGames')}</ButtonLink>
    </> : editable ? <>
      <p className="text-xs text-[#B6C2D4]">{t('flexibleDuel.fastHelp')}</p>
      {!validSize ? <p className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3.5 text-sm text-amber-200">{t('flexibleDuel.rosterSize', { count: actualCount })}</p> : <>
        <div className="rounded-xl border border-[#2B3D58] bg-[#0B1422] p-3.5">
          <h3 className="text-sm font-bold text-[#F8FAFC]">{t(recommended ? 'flexibleDuel.recommended' : 'flexibleDuel.customSettings')}</h3>
          <p className="mt-1 text-sm text-[#B6C2D4]">{t('flexibleDuel.searchLimits', limitSummary)}</p>
        </div>
        <details className="space-y-3 rounded-xl border border-[#2B3D58] bg-[#0B1422] px-3.5 py-2">
          <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-[#34D399]">{t('flexibleDuel.advancedSettings')}</summary>
          {!recommended && <Button type="button" variant="tertiary" onClick={() => setSettings(recommendedSettings)} disabled={persist.isPending}>
            {t('flexibleDuel.resetRecommended')}
          </Button>}
        <div className="grid gap-4 sm:grid-cols-2">{(['maxPartnerMeetings', 'maxOpponentMeetings'] as const).map(field => {
          const label = t(`flexibleDuel.${gamesPerFixture === 2 ? `${field}PerFixture` : field}`)
          return <label key={field} className="text-sm font-semibold text-[#F8FAFC]">{label}<select aria-label={label} className={inputClass} value={settings[field] ?? 'none'} disabled={persist.isPending} onChange={e => setSettings(s => ({ ...s, [field]: e.target.value === 'none' ? null : Number(e.target.value) }))}>
            {settings[field] !== null && settings[field]! > size - 1 ? <option value={settings[field]!} disabled>{settings[field]}</option> : null}{Array.from({ length: size - 1 }, (_, i) => i + 1).map(n => <option key={n} value={n} disabled={field === 'maxOpponentMeetings' && n * size < 2 * (size - 1)}>{n}</option>)}<option value="none">{t('flexibleDuel.noLimit')}</option>
          </select></label>
        })}</div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block text-sm font-semibold text-[#F8FAFC]">{t('flexibleDuel.maxRatingDifference')}
            <select aria-label={t('flexibleDuel.maxRatingDifference')} className={inputClass} value={settings.maxRatingDifference == null ? 'none' : 'limit'} disabled={persist.isPending} onChange={e => setSettings(s => ({ ...s, maxRatingDifference: e.target.value === 'none' ? null : 400 }))}>
              <option value="none">{t('flexibleDuel.noLimit')}</option><option value="limit">{t('flexibleDuel.setLimit')}</option>
            </select>
          </label>
          {settings.maxRatingDifference != null ? <label className="block text-sm font-semibold text-[#F8FAFC]">{t('flexibleDuel.ratingDifferencePoints')}
            <input type="number" min={0} step={1} aria-label={t('flexibleDuel.ratingDifferencePoints')} className={`${inputClass} sm:w-40`} value={Number.isFinite(settings.maxRatingDifference) ? settings.maxRatingDifference : ''} disabled={persist.isPending} onChange={e => setSettings(s => ({ ...s, maxRatingDifference: e.target.value === '' ? NaN : Number(e.target.value) }))} />
          </label> : null}
        </div>
        <p className="text-xs text-[#B6C2D4]">{t('flexibleDuel.ratingDifferenceHelp')}</p>
        <label className="block text-sm font-semibold text-[#F8FAFC]">{t('flexibleDuel.maxMatchProbability')}
          <input type="number" min={50} max={100} step={0.01} aria-label={t('flexibleDuel.maxMatchProbability')} className={`${inputClass} sm:w-40`} value={Number.isFinite(settings.maxMatchProbability) ? Math.round(settings.maxMatchProbability! * 10000) / 100 : ''} disabled={persist.isPending} onChange={e => setSettings(s => ({ ...s, maxMatchProbability: e.target.value === '' ? NaN : Number(e.target.value) / 100 }))} />
        </label>
        <p className="text-xs text-[#B6C2D4]">{t('flexibleDuel.matchProbabilityHelp', { max: Number.isFinite(settings.maxMatchProbability) ? Math.round(settings.maxMatchProbability! * 10000) / 100 : '—', min: Number.isFinite(settings.maxMatchProbability) ? Math.round((1 - settings.maxMatchProbability!) * 10000) / 100 : '—' })}</p>
        <p className="pb-1 text-xs text-[#B6C2D4]">{t(gamesPerFixture === 2 ? 'flexibleDuel.fixtureLimitHelp' : 'flexibleDuel.limitHelp')}</p>
        </details>
        {invalidLimits ? <p role="alert" className="text-sm text-[#F87171]">{t('flexibleDuel.invalidLimits')}</p> : null}
        <p className="text-xs text-[#B6C2D4]">{t('flexibleDuel.participation', { games: (size - 1) * gamesPerFixture })} {t('flexibleDuel.seasonBalanceLimit')}</p>
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant={preview ? 'secondary' : 'primary'} disabled={invalidLimits || !context.data || context.isFetching || busy || persist.isPending || noAlternative} onClick={() => void fastSearch()}>
            {t(preview ? 'flexibleDuel.shuffle' : notice === 'rosterLimited' ? 'flexibleDuel.continueConditions' : 'flexibleDuel.search')}
          </Button>
          {!busy && preview && !isOptimized ? <Button type="button" variant="secondary" disabled={invalidLimits || context.isFetching || persist.isPending}
            onClick={() => void fastSearch(true)}>{t('flexibleDuel.continueOptimizing')}</Button> : null}
          {!busy && noAlternative ? <Button type="button" variant="secondary" disabled={context.isFetching || persist.isPending}
            onClick={() => void checkBalance(true)}>{t('flexibleDuel.findAlternativeBalance')}</Button> : null}
          {!busy ? <Button type="button" variant="secondary" disabled={invalidLimits || !context.data || context.isFetching || persist.isPending}
            onClick={() => void checkBalance()}>{t('flexibleDuel.findBalance')}</Button> : null}
          {busy ? <Button type="button" variant="secondary" onClick={() => { stop(); setNotice(refining ? 'keptSchedule' : preview && !checkingBalance ? 'shuffleCancelled' : 'cancelled') }}>
            {t('flexibleDuel.cancel')}
          </Button> : null}
        </div>
        {busy ? <FixtureProgress key="search"
          milestone={checkingBalance ? 0 : livePreview ? 85 : squadProgress?.phase === 'optimizing' ? 60
            : squadProgress?.total ? 55 * squadProgress.checked / squadProgress.total : 0}
          label={checkingBalance
          ? t(balanceCap === null ? 'flexibleDuel.balanceStarting' : 'flexibleDuel.balanceProgress', { cap: (100 * (balanceCap ?? 0)).toFixed(2), seconds: elapsed })
          : livePreview ? t('flexibleDuel.optimizingPreview', { seconds: elapsed })
          : refining ? t('flexibleDuel.refiningProgress', { seconds: elapsed })
          : squadProgress?.phase === 'optimizing' ? t('flexibleDuel.fastProgress', { seconds: elapsed })
          : t('flexibleDuel.checkingConditions', { checked: squadProgress?.checked ?? 0, total: squadProgress?.total ?? '…', seconds: elapsed })}
        /> : preview && persist.isIdle && ['conditionsMet', 'improvedSchedule', 'optimalSchedule'].includes(notice)
          ? <FixtureProgress complete label="" /> : null}
        {balance && <div className="rounded-2xl border border-[#34D399]/40 bg-[#19283D] p-4 text-sm text-[#F8FAFC]">
          <p role="status">{t(`flexibleDuel.${alternativeBalance ? 'alternativeBalanceResult' : 'balanceResult'}.${balance.status}`, { cap: (100 * (balance.cap ?? 0)).toFixed(2) })}</p>
          {balance.ruledOutThrough !== null && balance.status !== 'proved' && balance.status !== 'impossible' && <p className="mt-1 text-[#B6C2D4]">
            {t(alternativeBalance ? 'flexibleDuel.alternativeLowerBound' : 'flexibleDuel.balanceLowerBound', { cap: (100 * balance.ruledOutThrough).toFixed(2) })}
          </p>}
          {balance.preview && <Button type="button" variant="secondary" className="mt-3" disabled={busy || persist.isPending || context.isFetching}
            onClick={useRecommendedLimit}>{t('flexibleDuel.useBalancePreview')}</Button>}
        </div>}
        {context.isFetching ? <p role="status" className="text-[#B6C2D4]">{t('common.loading')}</p> : null}
        {context.error ? <ErrorState message={context.error.message} /> : null}
        {noScheduleNotice || feedbackError ? <div ref={feedbackRef} role="alert" tabIndex={-1} className={`scroll-mt-6 rounded-2xl border p-4 text-sm focus:outline-none focus:ring-2 ${feedbackError ? 'border-[#F87171]/50 bg-[#F87171]/10 text-red-100 focus:ring-[#F87171]' : 'border-amber-400/40 bg-amber-500/10 text-amber-100 focus:ring-amber-400'}`}>
          <p className="font-bold">{t(feedbackError ? 'error.title' : noScheduleNotice === 'rosterLimited' ? 'flexibleDuel.searchTimeLimitTitle' : 'flexibleDuel.conditionsImpossibleTitle')}</p>
          <p className="mt-1">{feedbackError || t(`flexibleDuel.notice.${noScheduleNotice}`)}</p>
          {noScheduleNotice === 'rosterLimited' && squadProgress ? <p className="mt-2">{t('flexibleDuel.conditionCoverage', { checked: squadProgress.checked, total: squadProgress.total })}</p> : null}
          {!feedbackError ? <p className="mt-2 font-medium">{t('flexibleDuel.searchLimits', limitSummary)}</p> : null}
        </div> : null}
        {notice && !noScheduleNotice ? <p role="status" className="text-sm font-medium text-[#34D399]">{t(`flexibleDuel.notice.${notice}`)}</p> : null}
        {!busy && isOptimized && notice !== 'optimalSchedule' ? <p className="text-sm font-medium text-[#34D399]">{t('flexibleDuel.notice.optimalSchedule')}</p> : null}
        {split ? <div className="grid gap-4 sm:grid-cols-2">{split.squads.map((s, side) => <div key={side} className="rounded-2xl border border-[#2B3D58] bg-[#0B1422] p-4"><label className="text-sm font-bold text-[#F8FAFC]">{t(side ? 'leagueDuel.nameB' : 'leagueDuel.nameA')}<input className={inputClass} value={names[side]} maxLength={120} disabled={persist.isPending} onChange={e => { named.current = true; setNames(ns => side === 0 ? [e.target.value, ns[1]] : [ns[0], e.target.value]) }} /></label><div className="mt-3"><TeamColorField value={colors[side]!} disabled={persist.isPending} onChange={color => { setColors(side === 0 ? [color, colors[1]] : [colors[0], color]); persist.reset() }} /></div><ul className="mt-3 space-y-1 text-sm text-[#F8FAFC]">{s.map(id => <li key={id}>{playerName(id)} <span className="text-[#B6C2D4]">{!usesRanked(league.id) && pool.get(id) ? Math.round(pool.get(id)!.rating) : ''}</span></li>)}</ul></div>)}</div> : null}
        {selected && metrics && hardest ? <section aria-label={t('flexibleDuel.preview')} className="rounded-2xl border border-[#34D399]/40 bg-[#19283D] p-4 text-[#F8FAFC]">
            {livePreview ? <Button type="button" variant="secondary" className="mb-3" onClick={() => {
              stop(); accept(livePreview); setNotice('conditionsMet')
            }}>{t('flexibleDuel.useCurrentPreview')}</Button> : null}
            {selected.solver ? <p className="text-xs font-semibold text-[#34D399]">{t(selected.solver.coverageProof === 'roster' ? 'flexibleDuel.solverCoverageRoster' : selected.solver.coverageProof === 'squads' ? 'flexibleDuel.solverCoverageSquads' : 'flexibleDuel.solverFeasible')}</p> : null}
            <p className="mt-2">{t('flexibleDuel.matchMetrics', { worst: (100 * metrics.worstFavorite).toFixed(1), within: metrics.within60 * gamesPerFixture, total: selected.games.length * gamesPerFixture, average: (100 * metrics.averageFavorite).toFixed(1) })}</p>
            <div className="mt-2 text-sm text-[#B6C2D4]">
              <p>{t('flexibleDuel.opponentCoverage', { covered: metrics.coveredOpponents, possible: size * size })}</p>
              <p>{t('flexibleDuel.partnerCoverage', { covered: metrics.usedPartners, possible: size * (size - 1) })}</p>
              <p>{minPartners === maxPartners
                ? t('flexibleDuel.partnersPerPlayer', { partners: minPartners })
                : t('flexibleDuel.partnersPerPlayerRange', { min: minPartners, max: maxPartners })}</p>
            </div>
            <p className="mt-2 text-sm text-[#F8FAFC]">{t('flexibleDuel.hardest', { name: playerName(hardest.id), games: hardest.below40 * gamesPerFixture })}</p>
            <p className="mt-2 text-xs text-[#B6C2D4]">{t('flexibleDuel.actualCaps', { partner: metrics.maxPartnerMeetings, opponent: metrics.maxOpponentMeetings })}</p>
            <div className="mt-3 border-t border-[#2B3D58] pt-3"><SeasonForecastSummary forecast={metrics.forecast} names={names} /></div>
          </section> : null}
        {selected && split ? <details className="rounded-2xl border border-[#2B3D58] bg-[#0B1422] p-3.5"><summary className="min-h-11 cursor-pointer content-center font-semibold text-[#34D399]">{t('flexibleDuel.details')}</summary><div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-[#2B3D58] text-[#B6C2D4]">{[gamesPerFixture === 2 ? 'fixture' : 'game', 'round', 'sideA', 'sideB', 'chance'].map(key => <th key={key} className="p-2">{t(`flexibleDuel.${key}`)}</th>)}</tr></thead><tbody>{selected.games.map(g => { return <tr key={g.sequenceNumber} className="border-t border-[#2B3D58]/70"><td className="p-2">{g.sequenceNumber}</td><td className="p-2">{g.roundNumber}</td><td className="p-2">{g.homePoolPlayerIds.map(playerName).join(' + ')}</td><td className="p-2">{g.awayPoolPlayerIds.map(playerName).join(' + ')}</td><td className="p-2"><GameChance ids={[g.homePoolPlayerIds, g.awayPoolPlayerIds]} pool={context.data?.pool ?? []} /></td></tr> })}</tbody></table></div>
          <h4 className="mt-4 font-semibold text-[#F8FAFC]">{t('flexibleDuel.playerDetails')}</h4><ul className="space-y-1 text-sm text-[#B6C2D4]">{selected.metrics.players.map(p => <li key={p.id}>{t('flexibleDuel.playerRow', { name: playerName(p.id), games: p.games * gamesPerFixture, wins: (p.expectedWins * gamesPerFixture).toFixed(1), hard: p.below40 * gamesPerFixture, partners: p.partners, opponents: p.opponents })}</li>)}</ul>
          <h4 className="mt-4 font-semibold text-[#F8FAFC]">{t('flexibleDuel.opponentMatrix')}</h4><CountMatrix names={split.squads.map(s => s.map(playerName)) as [string[], string[]]} counts={selected.metrics.opponentCounts} />
          <h4 className="mt-4 font-semibold text-[#F8FAFC]">{t('flexibleDuel.partnerMatrix')}</h4>{split.squads.map((s, i) => <CountMatrix key={i} names={[s.map(playerName), s.map(playerName)]} counts={selected.metrics.partnerCounts[i]!} />)}
          <p className="mt-3 text-sm text-[#B6C2D4]">{t('flexibleDuel.missing')} {split.squads[0].flatMap((a, i) => split.squads[1].flatMap((b, j) => selected.metrics.opponentCounts[i]![j] === 0 ? [`${playerName(a)} / ${playerName(b)}`] : [])).join('; ') || t('flexibleDuel.none')}</p>
          <p className="mt-2 text-sm text-[#B6C2D4]">{t(gamesPerFixture === 2 ? 'flexibleDuel.fixtureRest' : 'flexibleDuel.rest', { consecutive: selected.metrics.backToBack, idle: selected.metrics.maxIdleGames })}</p>
        </details> : null}
        {persist.isPending && persist.variables && <FixtureProgress saving label={t('fixtureProgress.saving')} />}
        <div className="flex flex-wrap gap-3 border-t border-[#2B3D58] pt-4"><Button type="button" variant="secondary" disabled={disabled} onClick={() => persist.mutate(false)}>{t('flexibleDuel.saveDraft')}</Button><Button type="button" variant="primary" disabled={disabled} onClick={() => persist.mutate(true)}>{t('flexibleDuel.generate')}</Button></div>
      </>}
    </> : <p className="text-sm text-[#B6C2D4]">{t('flexibleDuel.adminOnly')}</p>}
    {(hasFixtures || !editable || !validSize) && feedbackError ? <ErrorState message={feedbackError} /> : null}
    <ButtonLink to={leaguePath('/setup?section=season')} variant="tertiary">{t('setup.seasonRosterManage')}</ButtonLink>
  </section>
}

function GameChance({ ids, pool }: { ids: [string[], string[]]; pool: PoolPlayer[] }) {
  if (ids.flat().some(id => !pool.some(p => p.id === id))) return <>—</>
  const skill = (side: number) => ids[side]!.map(id => { const p = pool.find(p => p.id === id)!; return { rating: p.rating, rd: p.rating_deviation, volatility: 0 } })
  const chance = teamWinProbability(skill(0), skill(1))!
  return <>{(chance * 100).toFixed(1)}% / {((1 - chance) * 100).toFixed(1)}%</>
}
function CountMatrix({ names, counts }: { names: [string[], string[]]; counts: number[][] }) {
  return <div className="mt-2 overflow-x-auto"><table className="text-left text-xs"><thead><tr><td />{names[1].map((n, i) => <th scope="col" key={i} className="p-2 text-[#B6C2D4]">{n}</th>)}</tr></thead><tbody>{names[0].map((n, i) => <tr key={i}><th scope="row" className="p-2 text-[#F8FAFC]">{n}</th>{counts[i]!.map((count, j) => <td key={j} className="border border-[#2B3D58] p-2 text-[#F8FAFC]">{count}</td>)}</tr>)}</tbody></table></div>
}
