import { Select } from '../components/Select'
import { useConfirm } from '../lib/confirmation'
import { useCallback, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { AdminLoginForm } from '../components/AdminLoginForm'
import { LanguageSwitcher } from '../components/LanguageSwitcher'
import { ErrorState, LoadingState, SetupBanner } from '../components/Layout'
import { useAuth } from '../context/AuthContext'
import { useTeamDuelRealtime } from '../hooks/useTeamDuelRealtime'
import { formatMatchDate } from '../lib/formatDate'
import {
  activateTeamDuelEvent,
  createTeamDuelTiebreak,
  deleteTeamDuelDraft,
  deleteTeamDuelHistory,
  deleteTeamDuelSquad,
  fetchTeamDuelEvents,
  fetchTeamDuelRegisteredPlayers,
  fetchTeamDuelSnapshot,
  fetchTeamDuelSquads,
  returnTeamDuelMatchToQueue,
  saveTeamDuelDraft,
  saveTeamDuelResult,
  saveTeamDuelSquad,
  setTeamDuelSquadArchived,
  startTeamDuelMatch,
  teamDuelEventsQueryKey,
  teamDuelPlayersQueryKey,
  teamDuelSnapshotQueryKey,
  teamDuelSquadsQueryKey,
} from '../lib/teamDuelApi'
import {
  generateTeamDuelSchedule,
  getTeamDuelScore,
  teamDuelPlayerName,
  validateTeamDuelScore,
} from '../lib/teamDuelSchedule'
import type {
  TeamDuelEvent,
  TeamDuelEventPlayer,
  TeamDuelMatch,
  TeamDuelRegisteredPlayer,
  TeamDuelSnapshot,
  TeamDuelSquad,
} from '../lib/teamDuelTypes'
import { Button, ButtonLink, SegmentedControl, StatusBadge } from '../components/ui'

const inputClass =
  'min-h-11 w-full rounded-xl border border-[#64748B] bg-[#0B1422] px-3 py-2 text-base text-[#F8FAFC] placeholder:text-[#94A3B8] outline-none focus-visible:border-[#34D399] focus-visible:ring-2 focus-visible:ring-[#34D399]/35 sm:text-sm'

function localDateInputValue() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

type HubTab = 'current' | 'history' | 'squads'

function TeamDuelShell({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation()
  const { isAdmin, signOut } = useAuth()
  return (
    <div className="min-h-dvh bg-[#080D16] text-[#F8FAFC]">
      <header className="border-b border-[#2B3D58] bg-[#0B1422]/95 backdrop-blur">
        <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link to="/" className="ds-interactive flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#34D399] font-black text-[#052E24] shadow-md hover:bg-[#4ADEAC]" aria-label={t('teamDuel.backToLeagues')}>
              TD
            </Link>
            <div className="min-w-0">
              <p className="truncate text-lg font-bold text-[#F8FAFC]">{t('teamDuel.title')}</p>
              <p className="hidden text-xs font-medium text-[#B6C2D4] sm:block">{t('teamDuel.subtitle')}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin ? <ButtonLink to="/players" variant="secondary">{t('nav.players')}</ButtonLink> : null}
            <ButtonLink to="/" variant="secondary">
              <span aria-hidden="true">←</span> {t('teamDuel.backToLeagues')}
            </ButtonLink>
            <LanguageSwitcher />
            {isAdmin ? (
              <Button type="button" variant="secondary" onClick={() => void signOut()}>
                {t('auth.signOut')}
              </Button>
            ) : (
              <ButtonLink to="/team-duel/login" variant="secondary">{t('auth.admin')}</ButtonLink>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-7">
        <SetupBanner />
        {children}
      </main>
    </div>
  )
}

export function TeamDuelLoginPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { isAdmin } = useAuth()
  return (
    <TeamDuelShell>
      {isAdmin ? (
        <div className="mx-auto max-w-md rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-6 text-center shadow-xl">
          <ButtonLink to="/team-duel" variant="primary">{t('teamDuel.title')}</ButtonLink>
        </div>
      ) : (
        <AdminLoginForm onSuccess={() => navigate('/team-duel', { replace: true })} />
      )}
    </TeamDuelShell>
  )
}

function EventName({ event, squads }: { event: TeamDuelEvent; squads?: TeamDuelSquad[] }) {
  const squadNames = new Map(squads?.map((squad) => [squad.id, squad.name]) ?? [])
  const defaultName = `${event.squad_a_name ?? squadNames.get(event.squad_a_id) ?? '—'} vs ${event.squad_b_name ?? squadNames.get(event.squad_b_id) ?? '—'}`
  return <>{event.title || defaultName}</>
}

function EventCard({
  event,
  squads,
  onDelete,
  deleting = false,
}: {
  event: TeamDuelEvent
  squads?: TeamDuelSquad[]
  onDelete?: (event: TeamDuelEvent) => void
  deleting?: boolean
}) {
  const { t, i18n } = useTranslation()
  const date = formatMatchDate(event.event_date, i18n.language)
  const badgeTone = event.status === 'completed' ? 'success' : event.status === 'draft' ? 'neutral' : 'info'
  return (
    <article className="rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-4 shadow-md">
      <Link to={`/team-duel/events/${event.id}`} className="ds-interactive group block rounded-xl p-1.5 hover:bg-[#19283D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="flex items-center gap-1.5 font-bold text-[#F8FAFC] group-hover:text-[#34D399]">
              <span className="truncate"><EventName event={event} squads={squads} /></span>
              <span aria-hidden="true" className="text-[#34D399]">›</span>
            </h3>
            <p className="mt-1 text-sm text-[#B6C2D4]">{date}</p>
          </div>
          <StatusBadge tone={badgeTone}>
            {t(`teamDuel.status.${event.status}`)}
          </StatusBadge>
        </div>
      </Link>
      {onDelete ? (
        <div className="mt-3 flex justify-end border-t border-[#2B3D58] pt-3">
          <Button
            type="button"
            variant="danger"
            disabled={deleting}
            onClick={() => onDelete(event)}
          >
            {deleting ? t('teamDuel.deletingHistory') : t('teamDuel.deleteHistory')}
          </Button>
        </div>
      ) : null}
    </article>
  )
}

function SquadEditor({
  players,
  squad,
  onCancel,
  onSave,
  saving,
}: {
  players: TeamDuelRegisteredPlayer[]
  squad: TeamDuelSquad | null
  onCancel: () => void
  onSave: (input: { name: string; playerIds: string[] }) => void
  saving: boolean
}) {
  const { t } = useTranslation()
  const initialMembers = squad?.members.map((member) => member.pool_player_id) ?? []
  const [name, setName] = useState(squad?.name ?? '')
  const [size, setSize] = useState(initialMembers.length || 4)
  const [playerIds, setPlayerIds] = useState<string[]>(() =>
    Array.from({ length: initialMembers.length || 4 }, (_, index) => initialMembers[index] ?? ''),
  )
  const complete = name.trim() !== '' && playerIds.length === size && playerIds.every(Boolean)
    && new Set(playerIds).size === size

  function changeSize(nextSize: number) {
    setSize(nextSize)
    setPlayerIds((current) =>
      Array.from({ length: nextSize }, (_, index) => current[index] ?? ''),
    )
  }

  return (
    <form
      className="rounded-2xl border border-[#2B3D58] bg-[#19283D] p-5 shadow-md"
      onSubmit={(event) => {
        event.preventDefault()
        if (complete) onSave({ name: name.trim(), playerIds })
      }}
    >
      <h3 className="ds-section-title text-[#F8FAFC]">{squad ? t('teamDuel.editSquad') : t('teamDuel.newSquad')}</h3>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold text-[#F8FAFC]">
          {t('teamDuel.squadName')}
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} className={`${inputClass} mt-1`} />
        </label>
        <label className="text-sm font-semibold text-[#F8FAFC]">
          {t('teamDuel.rosterSize')}
          <Select value={size} onValueChange={(value) => changeSize(Number(value))} className={`${inputClass} mt-1`}>
            {[4, 5, 6].map((value) => <option key={value} value={value}>{value}</option>)}
          </Select>
        </label>
      </div>
      <div className="mt-5 space-y-3">
        {playerIds.map((playerId, index) => (
          <label key={index} className="grid items-center gap-2 text-sm font-semibold text-[#F8FAFC] sm:grid-cols-[8rem_1fr]">
            <span>{t('teamDuel.rankLabel', { rank: index + 1 })}</span>
            <Select
              value={playerId}
              onValueChange={(selectedValue) => setPlayerIds((current) => current.map((value, playerIndex) => playerIndex === index ? selectedValue : value))}
              className={inputClass}
            >
              <option value="">{t('teamDuel.choosePlayer')}</option>
              {players.map((player) => (
                <option key={player.id} value={player.id} disabled={playerIds.includes(player.id) && playerId !== player.id}>
                  {player.name}
                </option>
              ))}
            </Select>
          </label>
        ))}
      </div>
      <p className="mt-3 text-xs text-[#B6C2D4]">{t('teamDuel.rankHelp')}</p>
      <Link to="/players" target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-[#34D399] underline underline-offset-2 hover:text-emerald-200">
        {t('teamDuel.addMissingPlayer')}
      </Link>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={!complete || saving}>{t('common.save')}</Button>
        <Button type="button" variant="secondary" onClick={onCancel}>{t('common.cancel')}</Button>
      </div>
    </form>
  )
}

function SquadManager({
  squads,
  players,
  events,
}: {
  squads: TeamDuelSquad[]
  players: TeamDuelRegisteredPlayer[]
  events: TeamDuelEvent[]
}) {
  const confirm = useConfirm()
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<TeamDuelSquad | null | undefined>(undefined)
  const saveMutation = useMutation({
    mutationFn: (input: { name: string; playerIds: string[] }) => saveTeamDuelSquad({
      id: editing?.id,
      name: input.name,
      poolPlayerIds: input.playerIds,
      expectedRevision: editing?.revision,
    }),
    onSuccess: async () => {
      setEditing(undefined)
      await queryClient.invalidateQueries({ queryKey: teamDuelSquadsQueryKey })
    },
  })
  const archiveMutation = useMutation({
    mutationFn: ({ squad, archived }: { squad: TeamDuelSquad; archived: boolean }) =>
      setTeamDuelSquadArchived(squad, archived),
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: teamDuelSquadsQueryKey }),
  })
  const deleteMutation = useMutation({
    mutationFn: deleteTeamDuelSquad,
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: teamDuelSquadsQueryKey }),
  })

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="ds-section-title text-[#F8FAFC]">{t('teamDuel.squads')}</h2><p className="text-sm text-[#B6C2D4]">{t('teamDuel.squadsHelp')}</p></div>
        {editing === undefined ? <Button type="button" variant="primary" onClick={() => setEditing(null)}>{t('teamDuel.newSquad')}</Button> : null}
      </div>
      {editing !== undefined ? (
        <div className="mt-5">
          <SquadEditor key={editing?.id ?? 'new'} players={players} squad={editing} saving={saveMutation.isPending} onCancel={() => setEditing(undefined)} onSave={(input) => saveMutation.mutate(input)} />
          {saveMutation.error ? <div className="mt-3"><ErrorState message={(saveMutation.error as Error).message} /></div> : null}
        </div>
      ) : null}
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {squads.map((squad) => {
          const isUsed = events.some((event) =>
            event.squad_a_id === squad.id || event.squad_b_id === squad.id,
          )
          return (
          <article key={squad.id} className={`rounded-2xl border bg-[#111C2E] p-5 shadow-md ${squad.status === 'archived' ? 'border-[#2B3D58]/60 opacity-75' : 'border-[#2B3D58]'}`}>
            <div className="flex items-start justify-between gap-3">
              <div><h3 className="ds-card-title text-[#F8FAFC]">{squad.name}</h3><p className="mt-1 text-xs font-bold uppercase tracking-wide text-[#B6C2D4]">{t(`teamDuel.squadStatus.${squad.status}`)}</p></div>
              <StatusBadge tone={squad.status === 'archived' ? 'neutral' : 'success'}>{t('teamDuel.playerCount', { count: squad.members.length })}</StatusBadge>
            </div>
            <ol className="mt-4 space-y-2">
              {squad.members.map((member) => <li key={member.rank_position} className="flex gap-3 rounded-xl border border-[#2B3D58] bg-[#0B1422] px-3 py-2 text-sm"><span className="font-bold tabular-nums text-[#34D399]">#{member.rank_position}</span><span className="font-semibold text-[#F8FAFC]">{member.player_name}</span></li>)}
            </ol>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="button" variant="secondary" onClick={() => setEditing(squad)}>{t('common.edit')}</Button>
              <Button type="button" variant="secondary" disabled={archiveMutation.isPending} onClick={() => archiveMutation.mutate({ squad, archived: squad.status === 'active' })}>
                {squad.status === 'active' ? t('teamDuel.archive') : t('teamDuel.restore')}
              </Button>
              {!isUsed ? (
                <Button
                  type="button"
                  variant="danger"
                  disabled={deleteMutation.isPending}
                  onClick={async () => {
                    if (await confirm(t('teamDuel.confirmDeleteSquad', { name: squad.name }), { tone: 'danger' })) {
                      deleteMutation.mutate(squad)
                    }
                  }}
                >
                  {deleteMutation.isPending && deleteMutation.variables?.id === squad.id
                    ? t('teamDuel.deletingSquad')
                    : t('teamDuel.deleteSquad')}
                </Button>
              ) : null}
            </div>
            {isUsed ? <p className="mt-3 text-xs font-medium text-[#B6C2D4]">{t('teamDuel.usedSquadArchiveOnly')}</p> : null}
          </article>
          )
        })}
      </div>
      {archiveMutation.error || deleteMutation.error ? (
        <div className="mt-4"><ErrorState message={((archiveMutation.error ?? deleteMutation.error) as Error).message} /></div>
      ) : null}
    </section>
  )
}

function DraftManager({ squads, events, liveEvent }: { squads: TeamDuelSquad[]; events: TeamDuelEvent[]; liveEvent?: TeamDuelEvent }) {
  const confirm = useConfirm()
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const activeSquads = squads.filter((squad) => squad.status === 'active')
  const [showForm, setShowForm] = useState(false)
  const [editingEvent, setEditingEvent] = useState<TeamDuelEvent | null>(null)
  const [title, setTitle] = useState('')
  const [eventDate, setEventDate] = useState(localDateInputValue)
  const [squadAId, setSquadAId] = useState('')
  const [squadBId, setSquadBId] = useState('')
  const [courtCount, setCourtCount] = useState(1)
  const squadA = activeSquads.find((squad) => squad.id === squadAId)
  const squadB = activeSquads.find((squad) => squad.id === squadBId)
  const squadAPlayerIds = new Set(squadA?.members.map((member) => member.pool_player_id) ?? [])
  const compatibleB = activeSquads.filter((squad) =>
    squad.id !== squadAId
    && (!squadA || squad.members.length === squadA.members.length)
    && !squad.members.some((member) => squadAPlayerIds.has(member.pool_player_id)),
  )
  const maxCourts = squadA ? Math.floor(squadA.members.length / 2) : 1
  const canSave = Boolean(eventDate && squadA && squadB && squadA.members.length === squadB.members.length)

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['team-duel'] })
  }
  const resetForm = () => {
    setShowForm(false)
    setEditingEvent(null)
    setTitle('')
    setEventDate(localDateInputValue())
    setSquadAId('')
    setSquadBId('')
    setCourtCount(1)
  }
  const editDraft = (event: TeamDuelEvent) => {
    setEditingEvent(event)
    setTitle(event.title ?? '')
    setEventDate(event.event_date)
    setSquadAId(event.squad_a_id)
    setSquadBId(event.squad_b_id)
    setCourtCount(event.court_count)
    setShowForm(true)
  }
  const saveMutation = useMutation({
    mutationFn: () => saveTeamDuelDraft({
      id: editingEvent?.id,
      eventDate,
      title,
      squadAId,
      squadBId,
      courtCount,
      expectedRevision: editingEvent?.revision,
    }),
    onSuccess: async () => {
      resetForm()
      await refresh()
    },
  })
  const activateMutation = useMutation({
    mutationFn: ({ event, size }: { event: TeamDuelEvent; size: number }) => activateTeamDuelEvent(event, size),
    onSuccess: refresh,
  })
  const deleteMutation = useMutation({ mutationFn: deleteTeamDuelDraft, onSuccess: refresh })
  const drafts = events.filter((event) => event.status === 'draft')

  return (
    <section className="mt-7 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5 shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="ds-section-title text-[#F8FAFC]">{t('teamDuel.drafts')}</h2><p className="text-sm text-[#B6C2D4]">{t('teamDuel.draftsHelp')}</p></div>
        <Button type="button" variant={showForm ? 'secondary' : 'primary'} onClick={() => { if (showForm) resetForm(); else setShowForm(true) }}>{t('teamDuel.createDuel')}</Button>
      </div>
      {showForm ? (
        <form className="mt-5 grid gap-4 rounded-2xl border border-[#2B3D58] bg-[#19283D] p-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); if (canSave) saveMutation.mutate() }}>
          <label className="text-sm font-semibold text-[#F8FAFC]">{t('teamDuel.eventDate')}<input type="date" required value={eventDate} onChange={(event) => setEventDate(event.target.value)} className={`${inputClass} mt-1`} /></label>
          <label className="text-sm font-semibold text-[#F8FAFC]">{t('teamDuel.optionalTitle')}<input value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} className={`${inputClass} mt-1`} /></label>
          <label className="text-sm font-semibold text-[#F8FAFC]">{t('teamDuel.teamA')}<Select required value={squadAId} onValueChange={(value) => { setSquadAId(value); setSquadBId(''); setCourtCount(1) }} className={`${inputClass} mt-1`}><option value="">{t('teamDuel.chooseSquad')}</option>{activeSquads.map((squad) => <option key={squad.id} value={squad.id}>{squad.name} ({squad.members.length})</option>)}</Select></label>
          <label className="text-sm font-semibold text-[#F8FAFC]">{t('teamDuel.teamB')}<Select required value={squadBId} onValueChange={(value) => setSquadBId(value)} className={`${inputClass} mt-1`}><option value="">{t('teamDuel.chooseSquad')}</option>{compatibleB.map((squad) => <option key={squad.id} value={squad.id}>{squad.name} ({squad.members.length})</option>)}</Select></label>
          <label className="text-sm font-semibold text-[#F8FAFC]">{t('teamDuel.courts')}<Select value={courtCount} onValueChange={(value) => setCourtCount(Number(value))} className={`${inputClass} mt-1`}>{Array.from({ length: maxCourts }, (_, index) => index + 1).map((count) => <option key={count} value={count}>{count}</option>)}</Select></label>
          <div className="flex items-end gap-2"><Button type="submit" variant="primary" disabled={!canSave || saveMutation.isPending}>{t('teamDuel.saveDraft')}</Button><Button type="button" variant="secondary" onClick={resetForm}>{t('common.cancel')}</Button></div>
        </form>
      ) : null}
      {saveMutation.error ? <div className="mt-3"><ErrorState message={(saveMutation.error as Error).message} /></div> : null}
      <div className="mt-5 space-y-3">
        {drafts.length === 0 ? <p className="text-sm text-[#B6C2D4]">{t('teamDuel.noDrafts')}</p> : drafts.map((event) => {
          const size = squads.find((squad) => squad.id === event.squad_a_id)?.members.length ?? 0
          return (
            <article key={event.id} className="flex flex-col gap-3 rounded-2xl border border-[#2B3D58] bg-[#0B1422] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div><h3 className="font-bold text-[#F8FAFC]"><EventName event={event} squads={squads} /></h3><p className="text-sm text-[#B6C2D4]">{event.event_date}</p></div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="primary" disabled={Boolean(liveEvent) || size < 4 || activateMutation.isPending} onClick={async () => { if (await confirm(t('teamDuel.confirmActivate'))) activateMutation.mutate({ event, size }) }}>{t('teamDuel.activate')}</Button>
                <Button type="button" variant="secondary" onClick={() => editDraft(event)}>{t('common.edit')}</Button>
                <Button type="button" variant="danger" disabled={deleteMutation.isPending} onClick={async () => { if (await confirm(t('teamDuel.confirmDeleteDraft'), { tone: 'danger' })) deleteMutation.mutate(event.id) }}>{t('common.delete')}</Button>
              </div>
            </article>
          )
        })}
      </div>
      {liveEvent ? <p className="mt-3 text-xs font-semibold text-amber-300">{t('teamDuel.liveBlocksActivation')}</p> : null}
      {activateMutation.error || deleteMutation.error ? <div className="mt-3"><ErrorState message={((activateMutation.error ?? deleteMutation.error) as Error).message} /></div> : null}
    </section>
  )
}

function TeamDuelHub() {
  const confirm = useConfirm()
  const { t } = useTranslation()
  const { isAdmin } = useAuth()
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<HubTab>('current')
  const eventsQuery = useQuery({ queryKey: teamDuelEventsQueryKey(isAdmin), queryFn: () => fetchTeamDuelEvents(isAdmin) })
  const squadsQuery = useQuery({ queryKey: teamDuelSquadsQueryKey, queryFn: fetchTeamDuelSquads, enabled: isAdmin })
  const playersQuery = useQuery({ queryKey: teamDuelPlayersQueryKey, queryFn: fetchTeamDuelRegisteredPlayers, enabled: isAdmin, refetchOnWindowFocus: 'always' })
  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['team-duel'] })
  }, [queryClient])
  const deleteHistoryMutation = useMutation({
    mutationFn: deleteTeamDuelHistory,
    onSuccess: refresh,
  })
  useTeamDuelRealtime(undefined, refresh)

  if (eventsQuery.isLoading || (isAdmin && (squadsQuery.isLoading || playersQuery.isLoading))) return <LoadingState />
  const error = eventsQuery.error ?? squadsQuery.error ?? playersQuery.error
  if (error) return <ErrorState message={(error as Error).message} />
  const events = eventsQuery.data ?? []
  const squads = squadsQuery.data ?? []
  const liveEvent = events.find((event) => event.status === 'active' || event.status === 'tiebreak_required')
  const history = events.filter((event) => event.status === 'completed')
  const tabOptions: Array<{ value: HubTab; label: string }> = [
    { value: 'current', label: t('teamDuel.current') },
    { value: 'history', label: t('teamDuel.history') },
    ...(isAdmin ? [{ value: 'squads' as const, label: t('teamDuel.squads') }] : []),
  ]

  return (
    <>
      <section className="overflow-hidden rounded-2xl border border-[#34D399]/30 bg-gradient-to-br from-[#111C2E] via-[#132539] to-[#0D2B27] p-6 text-[#F8FAFC] shadow-xl sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#34D399]">{t('teamDuel.eyebrow')}</p>
        <h1 className="mt-2 ds-page-title text-[#F8FAFC]">{t('teamDuel.heroTitle')}</h1>
        <p className="mt-2 max-w-2xl text-sm text-[#B6C2D4] sm:text-base">{t('teamDuel.heroBody')}</p>
      </section>
      <div className="mt-5">
        <SegmentedControl
          mode="tabs"
          ariaLabel={t('teamDuel.sections')}
          value={tab}
          onValueChange={setTab}
          fullWidth
          options={tabOptions}
        />
      </div>
      <div className="mt-5">
        {tab === 'current' ? (
          <>
            {liveEvent ? <EventCard event={liveEvent} squads={squads} /> : <div className="rounded-2xl border-2 border-dashed border-[#2B3D58] bg-[#111C2E] p-8 text-center"><h2 className="ds-section-title text-[#F8FAFC]">{t('teamDuel.noLiveTitle')}</h2><p className="mt-2 text-sm text-[#B6C2D4]">{t('teamDuel.noLiveBody')}</p></div>}
            {isAdmin ? <DraftManager squads={squads} events={events} liveEvent={liveEvent} /> : null}
          </>
        ) : null}
        {tab === 'history' ? (
          <section>
            <h2 className="ds-section-title mb-4 text-[#F8FAFC]">{t('teamDuel.history')}</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {history.map((event) => (
                <EventCard
                  key={event.id}
                  event={event}
                  squads={squads}
                  deleting={deleteHistoryMutation.isPending && deleteHistoryMutation.variables?.id === event.id}
                  onDelete={isAdmin ? async (selectedEvent) => {
                    if (await confirm(t('teamDuel.confirmDeleteHistory'), { tone: 'danger' })) {
                      deleteHistoryMutation.mutate(selectedEvent)
                    }
                  } : undefined}
                />
              ))}
              {history.length === 0 ? <p className="text-sm text-[#B6C2D4]">{t('teamDuel.noHistory')}</p> : null}
            </div>
            {deleteHistoryMutation.error ? (
              <div className="mt-4"><ErrorState message={(deleteHistoryMutation.error as Error).message} /></div>
            ) : null}
          </section>
        ) : null}
        {tab === 'squads' && isAdmin ? <SquadManager squads={squads} players={playersQuery.data ?? []} events={events} /> : null}
      </div>
    </>
  )
}

function playerMap(players: TeamDuelEventPlayer[]) {
  return new Map(players.map((player) => [`${player.side}:${player.rank_position}`, player.display_name]))
}

function MatchLineup({ match, names }: { match: TeamDuelMatch; names: ReadonlyMap<string, string> }) {
  const { t } = useTranslation()
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-sm">
      <div className="rounded-xl border border-[#2B3D58] bg-[#111C2E] px-3 py-3 text-center font-bold text-[#F8FAFC]">{teamDuelPlayerName(names, 'a', match.team_a_rank_1)} <span className="text-[#34D399]">+</span> {teamDuelPlayerName(names, 'a', match.team_a_rank_2)}</div>
      <span className="text-xs font-bold uppercase text-[#B6C2D4]">{t('common.vs')}</span>
      <div className="rounded-xl border border-[#2B3D58] bg-[#111C2E] px-3 py-3 text-center font-bold text-[#F8FAFC]">{teamDuelPlayerName(names, 'b', match.team_b_rank_1)} <span className="text-[#34D399]">+</span> {teamDuelPlayerName(names, 'b', match.team_b_rank_2)}</div>
    </div>
  )
}

function MatchScoreForm({ saving, onSave }: { match: TeamDuelMatch; saving: boolean; onSave: (a: number, b: number) => void }) {
  const confirm = useConfirm()
  const { t } = useTranslation()
  const [teamA, setTeamA] = useState('')
  const [teamB, setTeamB] = useState('')
  const [error, setError] = useState<string | null>(null)
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const a = Number(teamA)
    const b = Number(teamB)
    try {
      validateTeamDuelScore(a, b)
      setError(null)
      if (await confirm(t('teamDuel.confirmScore', { a, b }))) onSave(a, b)
    } catch {
      setError(t('teamDuel.invalidScore'))
    }
  }
  return (
    <form onSubmit={submit} className="mt-4">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <input aria-label={t('teamDuel.teamAScore')} type="number" min="0" inputMode="numeric" value={teamA} onChange={(event) => setTeamA(event.target.value)} className={`${inputClass} min-h-12 text-center text-2xl font-bold tabular-nums`} />
        <span className="font-bold text-[#B6C2D4]">–</span>
        <input aria-label={t('teamDuel.teamBScore')} type="number" min="0" inputMode="numeric" value={teamB} onChange={(event) => setTeamB(event.target.value)} className={`${inputClass} min-h-12 text-center text-2xl font-bold tabular-nums`} />
      </div>
      {error ? <p className="mt-2 text-xs font-bold text-[#F87171]">{error}</p> : null}
      <Button type="submit" variant="primary" fullWidth className="mt-3" disabled={saving || !teamA || !teamB}>{t('teamDuel.saveScore')}</Button>
    </form>
  )
}

function TiebreakForm({ snapshot, onCreate, saving }: { snapshot: TeamDuelSnapshot; onCreate: (a: [number, number], b: [number, number]) => void; saving: boolean }) {
  const { t } = useTranslation()
  const bySide = (side: 'a' | 'b') => snapshot.players.filter((player) => player.side === side).toSorted((a, b) => a.rank_position - b.rank_position)
  const [aRanks, setARanks] = useState<[number, number]>([1, 2])
  const [bRanks, setBRanks] = useState<[number, number]>([1, 2])
  const selectPair = (side: 'a' | 'b', pair: [number, number], setPair: (value: [number, number]) => void) => (
    <div className="grid grid-cols-2 gap-2">
      {[0, 1].map((index) => <Select key={index} value={pair[index]} onValueChange={(value) => { const next: [number, number] = [...pair] as [number, number]; next[index] = Number(value); setPair(next) }} className={inputClass}>{bySide(side).map((player) => <option key={player.rank_position} value={player.rank_position} disabled={pair[1 - index] === player.rank_position}>#{player.rank_position} {player.display_name}</option>)}</Select>)}
    </div>
  )
  return (
    <section className="mt-6 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-5">
      <h2 className="ds-section-title text-amber-200">{t('teamDuel.tiebreakTitle')}</h2><p className="mt-1 text-sm text-amber-100">{t('teamDuel.tiebreakHelp')}</p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <fieldset><legend className="mb-1.5 text-sm font-bold text-[#F8FAFC]">{snapshot.event.squad_a_name}</legend>{selectPair('a', aRanks, setARanks)}</fieldset>
        <fieldset><legend className="mb-1.5 text-sm font-bold text-[#F8FAFC]">{snapshot.event.squad_b_name}</legend>{selectPair('b', bRanks, setBRanks)}</fieldset>
      </div>
      <Button type="button" variant="primary" className="mt-4" disabled={saving || aRanks[0] === aRanks[1] || bRanks[0] === bRanks[1]} onClick={() => onCreate(aRanks, bRanks)}>{t('teamDuel.createTiebreak')}</Button>
    </section>
  )
}

function TeamDuelEventDetail({ eventId }: { eventId: string }) {
  const { t, i18n } = useTranslation()
  const { isAdmin } = useAuth()
  const queryClient = useQueryClient()
  const snapshotQuery = useQuery({ queryKey: teamDuelSnapshotQueryKey(eventId), queryFn: () => fetchTeamDuelSnapshot(eventId) })
  const refresh = useCallback(async () => { await queryClient.invalidateQueries({ queryKey: teamDuelSnapshotQueryKey(eventId) }); await queryClient.invalidateQueries({ queryKey: ['team-duel', 'events'] }) }, [eventId, queryClient])
  const connection = useTeamDuelRealtime(eventId, refresh)
  const startMutation = useMutation({ mutationFn: ({ match, court }: { match: TeamDuelMatch; court: number }) => startTeamDuelMatch(match, court), onSuccess: refresh })
  const returnMutation = useMutation({ mutationFn: returnTeamDuelMatchToQueue, onSuccess: refresh })
  const scoreMutation = useMutation({ mutationFn: ({ match, a, b }: { match: TeamDuelMatch; a: number; b: number }) => saveTeamDuelResult(match, a, b), onSuccess: refresh })
  const tiebreakMutation = useMutation({ mutationFn: ({ snapshot, a, b }: { snapshot: TeamDuelSnapshot; a: [number, number]; b: [number, number] }) => createTeamDuelTiebreak({ event: snapshot.event, teamARanks: a, teamBRanks: b }), onSuccess: refresh })

  if (snapshotQuery.isLoading) return <LoadingState />
  if (snapshotQuery.error || !snapshotQuery.data) return <ErrorState message={(snapshotQuery.error as Error | undefined)?.message ?? t('teamDuel.notFound')} />
  const snapshot = snapshotQuery.data
  const { event, players, matches } = snapshot
  const names = playerMap(players)
  const score = getTeamDuelScore(matches)
  const playing = matches.filter((match) => match.status === 'playing')
  const available = matches.filter((match) => match.status === 'available')
  const completed = matches.filter((match) => match.status === 'completed')
  const openCourts = Array.from({ length: event.court_count }, (_, index) => index + 1).filter((court) => !playing.some((match) => match.court_number === court))
  const busy = (match: TeamDuelMatch) => playing.some((active) => (
    [active.team_a_rank_1, active.team_a_rank_2].some((rank) => [match.team_a_rank_1, match.team_a_rank_2].includes(rank))
    || [active.team_b_rank_1, active.team_b_rank_2].some((rank) => [match.team_b_rank_1, match.team_b_rank_2].includes(rank))
  ))
  const error = startMutation.error ?? returnMutation.error ?? scoreMutation.error ?? tiebreakMutation.error
  const hasTiebreak = matches.some((match) => match.kind === 'tiebreak')
  const rounds = event.roster_size ? generateTeamDuelSchedule(event.roster_size) : []
  const date = formatMatchDate(event.event_date, i18n.language)

  return (
    <>
      <ButtonLink to="/team-duel" variant="tertiary">← {t('teamDuel.backToHub')}</ButtonLink>
      <section className="mt-2 overflow-hidden rounded-2xl border border-[#34D399]/30 bg-gradient-to-br from-[#111C2E] via-[#132539] to-[#0D2B27] p-6 text-[#F8FAFC] shadow-2xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={event.status === 'completed' ? 'success' : 'info'} pulse={event.status === 'active'}>
                {t(`teamDuel.status.${event.status}`)}
              </StatusBadge>
              <span className="text-xs font-semibold text-[#B6C2D4]">{date}</span>
              <span className="text-xs text-[#B6C2D4]">· {t(`rotation.connection.${connection}`)}</span>
            </div>
            <h1 className="mt-2 ds-page-title text-[#F8FAFC]"><EventName event={event} /></h1>
          </div>
          <div className="rounded-2xl border border-[#2B3D58] bg-[#0B1422]/85 px-5 py-3 text-center">
            <p className="ds-score tabular-nums text-[#34D399]">{score.teamA}–{score.teamB}</p>
            <p className="text-xs font-semibold text-[#B6C2D4]">{t('teamDuel.teamPoints')}</p>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="text-center text-lg font-bold text-[#F8FAFC]">{event.squad_a_name}</div>
          <span className="text-xs font-bold uppercase text-[#B6C2D4]">{t('common.vs')}</span>
          <div className="text-center text-lg font-bold text-[#F8FAFC]">{event.squad_b_name}</div>
        </div>
      </section>

      <section className="mt-5 grid gap-4 md:grid-cols-2">
        {(['a', 'b'] as const).map((side) => <article key={side} className="rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5 shadow-md"><h2 className="ds-card-title text-[#F8FAFC]">{side === 'a' ? event.squad_a_name : event.squad_b_name}</h2><ol className="mt-3 grid gap-2 sm:grid-cols-2">{players.filter((player) => player.side === side).toSorted((a, b) => a.rank_position - b.rank_position).map((player) => <li key={player.id} className="rounded-xl border border-[#2B3D58] bg-[#0B1422] px-3 py-2 text-sm text-[#F8FAFC]"><span className="mr-2 font-bold tabular-nums text-[#34D399]">#{player.rank_position}</span><span className="font-semibold">{player.display_name}</span></li>)}</ol></article>)}
      </section>

      {event.status !== 'completed' ? (
        <section className="mt-5">
          <h2 className="ds-section-title text-[#F8FAFC]">{t('teamDuel.liveCourts')}</h2>
          <div className="mt-4 grid gap-4 lg:grid-cols-3">{Array.from({ length: event.court_count }, (_, index) => index + 1).map((court) => { const match = playing.find((item) => item.court_number === court); return <article key={court} className={`min-h-56 rounded-2xl p-5 ${match ? 'border border-[#34D399]/50 bg-[#19283D] text-[#F8FAFC] shadow-xl' : 'border-2 border-dashed border-[#2B3D58] bg-[#111C2E]/70'}`}><h3 className={`text-sm font-bold uppercase tracking-wider ${match ? 'text-[#34D399]' : 'text-[#B6C2D4]'}`}>{t('teamDuel.courtNumber', { number: court })}</h3>{match ? <><div className="mt-4 rounded-xl border border-[#2B3D58] bg-[#0B1422] p-3"><MatchLineup match={match} names={names} /></div>{isAdmin ? <><MatchScoreForm key={match.id} match={match} saving={scoreMutation.isPending} onSave={(a, b) => scoreMutation.mutate({ match, a, b })} /><Button type="button" variant="tertiary" fullWidth className="mt-2" disabled={returnMutation.isPending} onClick={() => returnMutation.mutate(match)}>{t('teamDuel.returnQueue')}</Button></> : null}</> : <div className="flex min-h-40 items-center justify-center text-sm text-[#B6C2D4]">{t('teamDuel.courtOpen')}</div>}</article> })}</div>
        </section>
      ) : null}

      {available.length > 0 ? <section className="mt-6 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5 shadow-md"><h2 className="ds-section-title text-[#F8FAFC]">{t('teamDuel.queue')}</h2><div className="mt-4 space-y-4">{available.map((match) => { const blocked = busy(match); const bye = match.kind === 'standard' ? rounds[match.round_number - 1]?.byeRank : null; return <article key={match.id} className="rounded-2xl border border-[#2B3D58] bg-[#0B1422] p-4"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-bold uppercase tracking-wider text-[#B6C2D4]">{match.kind === 'tiebreak' ? t('teamDuel.tiebreak') : t('teamDuel.roundMatch', { round: match.round_number, match: match.sequence_number })}</span>{bye ? <span className="text-xs font-semibold text-[#B6C2D4]">{t('teamDuel.mirroredRest', { rank: bye })}</span> : null}</div><MatchLineup match={match} names={names} />{isAdmin ? <div className="mt-3 flex flex-wrap gap-2">{openCourts.map((court) => <Button key={court} type="button" variant="secondary" disabled={blocked || startMutation.isPending} onClick={() => startMutation.mutate({ match, court })}>{t('teamDuel.startCourt', { court })}</Button>)}{blocked ? <span className="self-center text-xs font-bold text-amber-300">{t('teamDuel.playersBusy')}</span> : null}</div> : null}</article>})}</div></section> : null}

      {event.status === 'tiebreak_required' && !hasTiebreak && isAdmin ? <TiebreakForm snapshot={snapshot} saving={tiebreakMutation.isPending} onCreate={(a, b) => tiebreakMutation.mutate({ snapshot, a, b })} /> : null}
      {event.status === 'tiebreak_required' && !hasTiebreak && !isAdmin ? <div className="mt-6 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-5 text-center font-bold text-amber-200">{t('teamDuel.awaitingTiebreak')}</div> : null}

      {completed.length > 0 ? <details className="mt-6 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-5 shadow-md" open={event.status === 'completed'}><summary className="min-h-11 cursor-pointer content-center text-lg font-bold text-[#F8FAFC]">{t('teamDuel.completedMatches', { count: completed.length })}</summary><div className="mt-4 space-y-3">{completed.map((match) => <article key={match.id} className="rounded-2xl border border-[#2B3D58] bg-[#0B1422] p-4"><div className="mb-2 flex items-center justify-between"><span className="text-xs font-bold text-[#B6C2D4]">{match.kind === 'tiebreak' ? t('teamDuel.tiebreak') : t('teamDuel.roundLabel', { round: match.round_number })}</span><span className="text-lg font-bold tabular-nums text-[#F8FAFC]">{match.team_a_score}–{match.team_b_score}</span></div><MatchLineup match={match} names={names} /></article>)}</div></details> : null}
      {error ? <div className="mt-5"><ErrorState message={(error as Error).message} /></div> : null}
    </>
  )
}

export function TeamDuelPage() {
  const { eventId } = useParams<{ eventId: string }>()
  return <TeamDuelShell>{eventId ? <TeamDuelEventDetail eventId={eventId} /> : <TeamDuelHub />}</TeamDuelShell>
}
