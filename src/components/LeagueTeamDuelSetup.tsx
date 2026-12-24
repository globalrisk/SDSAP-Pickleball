import { usesRanked } from '../lib/ranked'
import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { fetchLeagueDuelDraftPreview, generateLeagueDuelSeasonMatches, saveLeagueDuelDraft } from '../lib/leagueTeamDuelApi'
import { LEAGUE_DUEL_ROSTER_SIZES } from '../lib/leagueTeamDuel'
import { duelOpponentMeetingCaps, duelTierForRank } from '../lib/leagueDuelSchedule'
import { DUEL_DRAFT_PRIORITIES, createDuelDraftOptions, refreshDuelDraftOptions, isSelectedDuelDraftSaved, type DuelDraftOptions } from '../lib/duelDraftOptions'
import { ErrorState } from './Layout'
import { LeagueDuelTeamNameForm } from './LeagueDuelTeamNameForm'
import { TeamColorField } from './TeamColorField'
import { DEFAULT_TEAM_COLORS } from '../lib/teamColors'
import { seasonRosterQueryKey } from '../lib/seasonRosterApi'
import { SeasonForecastSummary } from './SeasonForecastSummary'
import { SeasonMatchDeletion } from './SeasonMatchDeletion'
import type { DuelDraftPriority, MatchWithTeams, Season, TeamWithPlayers } from '../types'
import { FlexibleDuelSetup } from './FlexibleDuelSetup'
import { Button, ButtonLink, StatusBadge } from './ui'

const inputClass =
  'mt-1 min-h-11 w-full rounded-xl border border-[#64748B] bg-[#0B1422] px-3 py-2 text-base font-normal text-[#F8FAFC] outline-none focus-visible:border-[#34D399] focus-visible:ring-2 focus-visible:ring-[#34D399]/35 sm:text-sm'

export function LeagueTeamDuelSetup(props: {
  season: Season; rosterIds: string[]; teams: TeamWithPlayers[]; fixtures: MatchWithTeams[] | undefined; hasFixtures: boolean; editable: boolean
}) {
  return props.season.duel_schedule_mode === 'flexible' || (!props.hasFixtures && props.editable)
    ? <FlexibleDuelSetup key={props.season.id} {...props} /> : <LegacyLeagueTeamDuelSetup {...props} />
}

function LegacyLeagueTeamDuelSetup({ season, rosterIds, teams, fixtures, hasFixtures, editable }: {
  season: Season; rosterIds: string[]; teams: TeamWithPlayers[]; fixtures: MatchWithTeams[] | undefined; hasFixtures: boolean; editable: boolean
}) {
  const { t } = useTranslation()
  const { league, leaguePath } = useLeague()
  const client = useQueryClient()
  const defaultPriority = season.duel_draft_priority ?? (teams.length ? 'opponent_variety' : 'balance')
  const [selection, setSelection] = useState<{ seasonId: string; priority: DuelDraftPriority }>({ seasonId: season.id, priority: defaultPriority })
  const selectedPriority = selection.seasonId === season.id ? selection.priority : defaultPriority
  const [options, setOptions] = useState<DuelDraftOptions | null>(null)
  const [refreshFailed, setRefreshFailed] = useState(false)
  const interacted = useRef(false)
  const [names, setNames] = useState<[string, string]>([t('leagueDuel.squadA'), t('leagueDuel.squadB')])
  const [colorDraft, setColors] = useState<[string, string] | null>(null)
  const colors: [string, string] = colorDraft ?? [teams[0]?.color ?? DEFAULT_TEAM_COLORS[0], teams[1]?.color ?? DEFAULT_TEAM_COLORS[1]]
  const validSize = (LEAGUE_DUEL_ROSTER_SIZES as readonly number[]).includes(rosterIds.length)
  const meetingCaps = validSize ? duelOpponentMeetingCaps(rosterIds.length / 2) : undefined
  const needsTierDraft = teams.length > 0 && !hasFixtures && (season.duel_schedule_mode !== 'tier_matched'
    || season.duel_draft_rating_revision == null || !season.duel_draft_rating_fingerprint)
  const preview = useQuery({
    queryKey: ['league-duel-draft', season.id, [...rosterIds].sort().join(':')],
    queryFn: () => fetchLeagueDuelDraftPreview(league.id, season.id, rosterIds),
    enabled: editable && !hasFixtures && validSize,
    staleTime: 0,
  })
  const savedCandidate = preview.data?.candidates[season.duel_draft_priority ?? 'opponent_variety']
    .find((draft) => isSelectedDuelDraftSaved(draft, season, teams, preview.data))
  const currentOptions = preview.data ? options?.snapshotKey === preview.data.snapshotKey ? options
    : createDuelDraftOptions(preview.data.snapshotKey, preview.data.candidates, savedCandidate) : null
  useEffect(() => {
    if (preview.data) setOptions((previous) => {
      if (previous?.snapshotKey === preview.data.snapshotKey) {
        if (!interacted.current && savedCandidate && previous.drafts.find((draft) => draft.priority === savedCandidate.priority)?.id !== savedCandidate.id) {
          return createDuelDraftOptions(preview.data.snapshotKey, preview.data.candidates, savedCandidate)
        }
        return previous
      }
      interacted.current = false
      return createDuelDraftOptions(preview.data.snapshotKey, preview.data.candidates, savedCandidate)
    })
    if (preview.isSuccess) setRefreshFailed(false)
  }, [preview.data, preview.isSuccess, savedCandidate])
  const selected = currentOptions?.drafts.find((draft) => draft.priority === selectedPriority)
  const colorsSaved = selected?.squads.every((squad, side) => {
    const savedTeam = teams.find(team => team.players.some(player => player.pool_player_id === squad[0]?.id))
    return savedTeam?.color.toLowerCase() === colors[side]?.toLowerCase()
  })
  const selectionSaved = isSelectedDuelDraftSaved(selected, season, teams, preview.data) && !!colorsSaved
  const previewUnavailable = preview.isError || refreshFailed || preview.isFetching
  async function refreshOptions() {
    interacted.current = true
    const previous = currentOptions
    save.reset(); generate.reset()
    const result = await preview.refetch()
    if (result.isError || !result.data) { setRefreshFailed(true); return }
    setRefreshFailed(false)
    const data = result.data
    client.setQueryData(seasonRosterQueryKey(season.id), data.rosterIds)
    setOptions(previous ? refreshDuelDraftOptions(previous, data.snapshotKey, data.candidates)
      : createDuelDraftOptions(data.snapshotKey, data.candidates))
  }
  async function invalidate() {
    await Promise.all(['teams', 'teams-with-players', 'matches', 'seasons', 'assigned-pool-players'].map((key) => client.invalidateQueries({ queryKey: [key] })))
  }
  const save = useMutation({
    mutationFn: async () => {
      if (!selected || !preview.data || previewUnavailable) throw new Error(t('leagueDuel.selectDraft'))
      await saveLeagueDuelDraft(season.id, selected, names, preview.data.revision, preview.data.fingerprint, colors)
    },
    onSuccess: invalidate,
    onError: (error: Error) => { if (error.message.includes('DUEL_STALE_DRAFT')) void preview.refetch() },
  })
  const generate = useMutation({
    mutationFn: () => {
      if (!selectionSaved || previewUnavailable) throw new Error(t('leagueDuel.saveBeforeGenerate'))
      return generateLeagueDuelSeasonMatches(season.id)
    },
    onSuccess: invalidate,
    onError: (error: Error) => { if (error.message.includes('DUEL_STALE_DRAFT')) void preview.refetch() },
  })
  const actionError = save.error ?? generate.error

  return <section className="mb-8 space-y-4 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5 shadow-md">
    <h2 className="ds-section-title text-[#F8FAFC]">{t('leagueDuel.title')}</h2>
    <p className="text-sm text-[#B6C2D4]">{t('leagueDuel.rules')}</p>
    {teams.length > 0 ? <div className="grid gap-4 sm:grid-cols-2">
      {teams.map((team) => <div key={team.id} className="rounded-2xl border border-[#2B3D58] border-t-2 bg-[#0B1422] p-3.5" style={{ borderTopColor: team.color }}>
        <h3 className="flex items-center gap-2 font-bold text-[#F8FAFC]"><span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/25" style={{ backgroundColor: team.color }} />{team.name}</h3>
        {editable ? <LeagueDuelTeamNameForm team={team} disabled={save.isPending || generate.isPending} /> : null}
        <ol className="mt-2.5 space-y-1.5 text-sm text-[#F8FAFC]">{[...team.players].sort((a, b) => (a.duel_rank ?? 0) - (b.duel_rank ?? 0)).map((player) =>
          <li key={player.id} className="break-words">#{player.duel_rank} {player.name}{player.duel_tier ? <StatusBadge tone="success" className="ml-2">{t(`leagueDuel.tier.${player.duel_tier}`)}</StatusBadge> : null}</li>)}</ol>
      </div>)}
    </div> : null}
    {editable && teams.length > 0 ? <p className="text-sm text-[#B6C2D4]">{t('leagueDuel.renameHelp')}</p> : null}
    {teams.length > 0 ? <p className="text-sm font-semibold text-[#34D399]">{t('leagueDuel.savedPriority', { priority: t(`leagueDuel.priority.${season.duel_draft_priority ?? 'opponent_variety'}`) })}</p> : null}
    {hasFixtures ? <p className="text-sm font-semibold text-[#34D399]">{t('leagueDuel.frozen')}</p> : null}
    {editable && hasFixtures && fixtures?.length ? <SeasonMatchDeletion season={season} fixtures={fixtures}
      busy={save.isPending || generate.isPending} onCleared={() => { save.reset(); generate.reset(); setOptions(null) }} /> : null}
    {editable && !hasFixtures ? <>
      {needsTierDraft ? <p className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3.5 text-sm text-amber-200">{t('leagueDuel.rebuildDraft')}</p> : null}
      {!validSize ? <p className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3.5 text-sm text-amber-200">{t('leagueDuel.rosterSize', { count: rosterIds.length })}</p> : <>
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="ds-card-title text-[#F8FAFC]">{t('leagueDuel.draftTitle')}</h3>
          <Button type="button" variant="secondary" disabled={preview.isFetching || save.isPending || generate.isPending} onClick={() => void refreshOptions()}>{t('leagueDuel.refresh')}</Button>
        </div>
        {preview.isFetching ? <p role="status" className="text-[#B6C2D4]">{t('common.loading')}</p> : null}
        {preview.error ? <ErrorState message={(preview.error as Error).message} /> : null}
        <p className="text-sm text-emerald-200">{t('leagueDuel.tierComposition')}</p>
        <p className="text-xs text-[#B6C2D4]">{t('leagueDuel.balanceHelp')}</p>
        <p className="text-xs font-semibold text-[#34D399]">{t('leagueDuel.seasonBalanceLimit')}</p>
        {meetingCaps ? <p className="text-xs text-[#B6C2D4]">{t('leagueDuel.opponentLimits', meetingCaps)}</p> : null}
        <p className="text-xs text-[#B6C2D4]">{t('leagueDuel.refreshHelp')}</p>
        {currentOptions?.drafts.length === 2 && currentOptions.drafts[0]!.splitId === currentOptions.drafts[1]!.splitId ? <p className="text-sm text-[#B6C2D4]">{t('leagueDuel.sameSquads')}</p> : null}
        <div className="space-y-3">{currentOptions ? DUEL_DRAFT_PRIORITIES.map((priority) => {
          const draft = currentOptions.drafts.find(draft => draft.priority === priority)
          if (!draft) return <label key={priority} className="block rounded-2xl border border-[#2B3D58] bg-[#0B1422] p-4 text-[#B6C2D4]">
            <div className="flex items-center gap-3"><input type="radio" name="duel-draft" value={priority} checked={false} disabled className="size-5" /><span className="font-semibold">{t(`leagueDuel.priority.${priority}`)}</span></div>
            <p role="status" className="mt-2 text-sm text-amber-300">{t('leagueDuel.noEligible')}</p>
          </label>
          return <label key={priority} className={`ds-interactive block cursor-pointer rounded-2xl border p-4 ${draft.id === selected?.id ? 'border-[#34D399] bg-[#19283D] ring-1 ring-[#34D399]/35' : 'border-[#2B3D58] bg-[#0B1422] hover:border-[#64748B]'}`}>
          <div className="flex items-center gap-3"><input type="radio" name="duel-draft" value={draft.id} checked={draft.id === selected?.id} onChange={() => { interacted.current = true; setSelection({ seasonId: season.id, priority: draft.priority }); save.reset(); generate.reset() }} disabled={save.isPending || generate.isPending || preview.isFetching} className="size-5 accent-[#34D399]" /><span className="font-semibold text-[#F8FAFC]">{t(`leagueDuel.priority.${draft.priority}`)}</span></div>
          <p className="mt-2 text-xs text-[#B6C2D4]">{t(`leagueDuel.priorityHelp.${draft.priority}`)}</p>
          <p className="mt-2 text-sm text-[#F8FAFC]">{t('leagueDuel.draftMetrics', { percent: (draft.worstFavorite * 100).toFixed(1), meetings: draft.schedule.opponentEncounterCounts[0], repeats: draft.repeatedPartnerships })}</p>
          <div className="mt-2"><SeasonForecastSummary forecast={draft.schedule.seasonForecast} names={[t('leagueDuel.squadA'), t('leagueDuel.squadB')]} /></div>
          {currentOptions.notices[draft.priority] ? <p role="status" className="mt-2 text-sm text-amber-300">{t(`leagueDuel.${currentOptions.notices[draft.priority]}`)}</p> : null}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">{draft.squads.map((squad, side) => <div key={side}><p className="text-sm font-bold text-[#F8FAFC]">{t(side === 0 ? 'leagueDuel.squadA' : 'leagueDuel.squadB')}</p><ol className="mt-1 space-y-1.5 text-sm text-[#F8FAFC]">{squad.map((player, rank) => <li key={player.id}>#{rank + 1} {player.name} {!usesRanked(league.id) && <span className="text-[#B6C2D4]">({Math.round(player.rating)})</span>} <StatusBadge tone="success" className="ml-1">{t(`leagueDuel.tier.${duelTierForRank(rank + 1, squad.length)}`)}</StatusBadge></li>)}</ol></div>)}</div>
        </label>}) : null}</div>
        <div className="grid gap-3 sm:grid-cols-2">{names.map((name, side) => <label key={side} className="text-sm font-semibold text-[#F8FAFC]">{t(side === 0 ? 'leagueDuel.nameA' : 'leagueDuel.nameB')}<input value={name} maxLength={120} disabled={save.isPending || generate.isPending} onChange={(e) => setNames((current) => side === 0 ? [e.target.value, current[1]] : [current[0], e.target.value])} className={inputClass} /></label>)}</div>
        <div className="grid gap-3 sm:grid-cols-2">{colors.map((color, side) => <TeamColorField key={side} value={color} disabled={save.isPending || generate.isPending} onChange={next => { setColors(side === 0 ? [next, colors[1]] : [colors[0], next]); save.reset() }} />)}</div>
        <Button type="button" variant={teams.length === 2 ? 'secondary' : 'primary'} disabled={!selected || previewUnavailable || save.isPending || generate.isPending || names.some((name) => !name.trim())} onClick={() => { generate.reset(); save.mutate() }}>{save.isPending ? t('common.loading') : t('leagueDuel.saveDraft')}</Button>
        {save.isSuccess ? <p role="status" className="text-sm text-[#34D399]">{t('leagueDuel.draftSaved')}</p> : null}
        {teams.length === 2 ? <div className="border-t border-[#2B3D58] pt-4"><p className="mb-3 text-sm text-[#B6C2D4]">{t('leagueDuel.generateHelp', { games: rosterIds.length / 2 * (rosterIds.length / 2 - 1) / 2, appearances: rosterIds.length / 2 - 1 })}</p>{!selectionSaved ? <p className="mb-3 text-sm text-amber-300">{t('leagueDuel.saveBeforeGenerate')}</p> : null}<Button type="button" variant="primary" disabled={needsTierDraft || !selectionSaved || previewUnavailable || generate.isPending || save.isPending} onClick={() => generate.mutate()}>{generate.isPending ? t('common.loading') : t('leagueDuel.generate')}</Button></div> : null}
      </>}
      <ButtonLink to={leaguePath('/setup?section=season')} variant="tertiary">{t('setup.seasonRosterManage')}</ButtonLink>
    </> : null}
    {actionError ? <ErrorState message={actionError.message.includes('DUEL_STALE_DRAFT') ? t('leagueDuel.staleDraft')
      : actionError.message.includes('DUEL_SEASON_BALANCE') ? t('leagueDuel.seasonBalanceRequired')
      : actionError.message.includes('DUEL_CLEAR_BLOCKED') ? t('leagueDuel.clearBlocked')
        : actionError.message.includes('DUEL_CLEAR_STALE') ? t('leagueDuel.clearStale') : actionError.message} /> : null}
    {hasFixtures ? <ButtonLink to={leaguePath('/matches')} variant="secondary">{t('leagueDuel.viewGames')}</ButtonLink> : null}
  </section>
}
