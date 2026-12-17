import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useTeamsWithPlayers } from '../hooks/useTeams'
import { useMatchPlayerMeta } from '../hooks/useMatchPlayerMeta'
import type { TeamWithPlayers } from '../types'
import { MatchPlayerRow } from './MatchHonorFx'
import { PlayerAvatar } from './PlayerAvatar'
import { RankedBadge } from './RankCrest'
import { division } from '../lib/ranked'
import type { PlayerRankingRow } from '../types'

type Meta = ReturnType<typeof useMatchPlayerMeta>

function placedScore(row?: PlayerRankingRow) {
  return row?.rank != null && !row.provisional ? row.ranked?.rp : undefined
}

function LineupCrest({ score }: { score?: number }) {
  const { t, i18n } = useTranslation()
  const label = score == null ? t('lineups.unranked') : division(score, i18n?.language).label
  return <span role="img" aria-label={label} title={label}
    className="inline-grid size-10 shrink-0 place-items-center">
    {score == null
      ? <span className="grid size-4/5 place-items-center rounded-full border border-dashed border-slate-500 bg-slate-900 text-xs font-bold text-slate-300">?</span>
      : <RankedBadge score={score} className="w-full drop-shadow-md" />}
  </span>
}

function SquadRoster({ team, meta }: { team: TeamWithPlayers; meta: Meta }) {
  const { t } = useTranslation()
  const { rankingsById, honors, isRankedLeagueBoard } = meta
  const players = team.players.map(player => {
    const ranking = rankingsById.get(player.pool_player_id)
    const score = placedScore(ranking)
    return { player, ranking, score }
  })
  const scores = players.flatMap(({ score }) => score == null ? [] : [score])
  const average = scores.length === players.length && scores.length
    ? scores.reduce((sum, n) => sum + n, 0) / scores.length : undefined

  return <section className="min-w-0 rounded-xl border border-slate-800 border-t-2 bg-[#070a12] p-3" style={{ borderTopColor: team.color }}>
    <h3 className="flex items-center justify-between gap-2 font-bold text-white">
      <span className="[overflow-wrap:anywhere]">{team.name}</span>
      <span className="shrink-0 text-xs text-slate-300">{t('lineups.players', { count: players.length })}</span>
    </h3>
    <ul className="my-2 divide-y divide-slate-800">
      {players.map(({ player, ranking, score }) => {
        const id = player.pool_player_id
        return <li key={player.id} className="flex items-center gap-2 py-1">
          <div className="min-w-0 flex-1">
            <MatchPlayerRow compact name={player.name} poolPlayerId={id} ranking={ranking}
              honor={honors.byPlayerId[id]} executioner={honors.executioner?.playerId === id ? honors.executioner : undefined} />
          </div>
          {isRankedLeagueBoard && <LineupCrest score={score} />}
        </li>
      })}
    </ul>
    {isRankedLeagueBoard && <div className="flex items-center justify-between border-t border-slate-700 pt-2 text-sm font-semibold text-emerald-300">
      {t('lineups.rank')}<LineupCrest score={average} />
    </div>}
  </section>
}

export function SquadLineups({ ids }: { ids: string[] }) {
  const { t } = useTranslation()
  const query = useTeamsWithPlayers()
  const meta = useMatchPlayerMeta()
  const teams = ids.flatMap(id => query.data?.find(team => team.id === id) ?? [])
  if (query.isLoading) return <p role="status">{t('common.loading')}</p>
  if (teams.length !== ids.length) return <p role="status">{t('lineups.unavailable')}</p>
  return <details className="group mt-3">
    <summary className="cursor-pointer list-none text-center text-sm font-semibold text-emerald-300">
      <span className="grid grid-cols-2 gap-4">
        {teams.map(team => <span key={team.id} className="flex flex-col items-center gap-1">
          <span className="flex items-center -space-x-2">
            {team.players.slice(0, 3).map(player => <PlayerAvatar key={player.id} name={player.name}
              avatarUrl={meta.rankingsById.get(player.pool_player_id)?.avatarUrl} size="sm" tone="dark"
              className="ring-2 ring-slate-950" />)}
            {team.players.length > 3 && <span aria-hidden className="z-10 grid size-6 place-items-center rounded-full bg-slate-700 text-xs text-white ring-2 ring-slate-950">+{team.players.length - 3}</span>}
          </span>
          <span className="text-xs text-slate-300">{t('lineups.players', { count: team.players.length })}</span>
        </span>)}
      </span>
      <span className="block py-3 group-open:hidden">{t('lineups.view')} ⌄</span>
      <span className="hidden py-3 group-open:block">{t('lineups.hide')} ⌃</span>
    </summary>
    <div className="grid gap-3 md:grid-cols-2">
      {teams.map(team => <SquadRoster key={team.id} team={team} meta={meta} />)}
    </div>
  </details>
}

function SelectedSquad({ id, meta }: { id: string; meta: Meta }) {
  const { t } = useTranslation()
  const query = useTeamsWithPlayers()
  const team = query.data?.find(item => item.id === id)
  return team ? <SquadRoster team={team} meta={meta} /> :
    <p role="status">{t(query.isLoading ? 'common.loading' : 'lineups.unavailable')}</p>
}

export function SquadButton({ id, name, meta }: { id: string; name: string; meta: Meta }) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const label = t('lineups.open', { name })
  return <>
    <button type="button" aria-label={label} aria-haspopup="dialog" className="-my-3 min-h-11 cursor-pointer text-left uppercase underline decoration-dotted underline-offset-4"
      onClick={event => {
        event.stopPropagation()
        setOpen(true)
        dialog.current?.showModal()
      }}>{name} ›</button>
    <dialog ref={dialog} aria-label={label} onClose={() => setOpen(false)} onClick={event => event.stopPropagation()}
      className="m-auto max-h-[85dvh] w-[min(94vw,28rem)] overflow-y-auto rounded-2xl bg-slate-900 px-3 pb-3 text-left text-sm font-normal tracking-normal text-white normal-case backdrop:bg-black/75">
      <button type="button" className="sticky top-0 z-10 block min-h-11 w-full bg-slate-900 text-right font-semibold text-emerald-300"
        onClick={() => dialog.current?.close()}>{t('common.close')} ×</button>
      {open && <SelectedSquad id={id} meta={meta} />}
    </dialog>
  </>
}
