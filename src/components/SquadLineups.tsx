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

  return <section className="min-w-0 rounded-2xl border border-[#2B3D58] border-t-2 bg-[#0B1422] p-3.5" style={{ borderTopColor: team.color }}>
    <h3 className="flex items-center justify-between gap-2 font-bold text-[#F8FAFC]">
      <span className="[overflow-wrap:anywhere]">{team.name}</span>
      <span className="shrink-0 text-xs text-[#B6C2D4]">{t('lineups.players', { count: players.length })}</span>
    </h3>
    <ul className="my-2 divide-y divide-[#2B3D58]/70">
      {players.map(({ player, ranking, score }) => {
        const id = player.pool_player_id
        return <li key={player.id} className="flex items-center gap-2 py-1.5">
          <div className="min-w-0 flex-1">
            <MatchPlayerRow compact name={player.name} poolPlayerId={id} ranking={ranking}
              honor={honors.byPlayerId[id]} executioner={honors.executioner?.playerId === id ? honors.executioner : undefined} />
          </div>
          {isRankedLeagueBoard && <LineupCrest score={score} />}
        </li>
      })}
    </ul>
    {isRankedLeagueBoard && <div className="flex items-center justify-between border-t border-[#2B3D58] pt-2.5 text-sm font-semibold text-[#34D399]">
      {t('lineups.rank')}<LineupCrest score={average} />
    </div>}
  </section>
}

export function SquadLineups({ ids }: { ids: string[] }) {
  const { t } = useTranslation()
  const query = useTeamsWithPlayers()
  const meta = useMatchPlayerMeta()
  const teams = ids.flatMap(id => query.data?.find(team => team.id === id) ?? [])
  if (query.isLoading) return <p role="status" className="text-sm text-[#B6C2D4]">{t('common.loading')}</p>
  if (teams.length !== ids.length) return <p role="status" className="text-sm text-[#B6C2D4]">{t('lineups.unavailable')}</p>
  return <details className="group mt-3">
    <summary className="ds-interactive cursor-pointer list-none rounded-xl border border-[#2B3D58] bg-[#0B1422] px-3 pt-3 text-center text-sm font-semibold text-[#34D399] hover:border-[#64748B]">
      <span className="grid grid-cols-2 gap-4">
        {teams.map(team => <span key={team.id} className="flex flex-col items-center gap-1">
          <span className="flex items-center -space-x-2">
            {team.players.slice(0, 3).map(player => <PlayerAvatar key={player.id} name={player.name}
              avatarUrl={meta.rankingsById.get(player.pool_player_id)?.avatarUrl} size="sm" tone="dark"
              className="ring-2 ring-[#0B1422]" />)}
            {team.players.length > 3 && <span aria-hidden className="z-10 grid size-6 place-items-center rounded-full bg-[#263750] text-xs text-[#F8FAFC] ring-2 ring-[#0B1422]">+{team.players.length - 3}</span>}
          </span>
          <span className="text-xs text-[#B6C2D4]">{t('lineups.players', { count: team.players.length })}</span>
        </span>)}
      </span>
      <span className="block py-3 group-open:hidden">{t('lineups.view')} ⌄</span>
      <span className="hidden py-3 group-open:block">{t('lineups.hide')} ⌃</span>
    </summary>
    <div className="mt-3 grid gap-3 md:grid-cols-2">
      {teams.map(team => <SquadRoster key={team.id} team={team} meta={meta} />)}
    </div>
  </details>
}

function SelectedSquad({ id, meta }: { id: string; meta: Meta }) {
  const { t } = useTranslation()
  const query = useTeamsWithPlayers()
  const team = query.data?.find(item => item.id === id)
  return team ? <SquadRoster team={team} meta={meta} /> :
    <p role="status" className="text-sm text-[#B6C2D4]">{t(query.isLoading ? 'common.loading' : 'lineups.unavailable')}</p>
}

export function SquadButton({ id, name, meta }: { id: string; name: string; meta: Meta }) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const label = t('lineups.open', { name })
  return <>
    <button type="button" aria-label={label} aria-haspopup="dialog" className="ds-interactive -my-3 min-h-11 cursor-pointer text-left uppercase underline decoration-[#64748B] decoration-dotted underline-offset-4 hover:text-[#34D399]"
      onClick={event => {
        event.stopPropagation()
        setOpen(true)
        dialog.current?.showModal()
      }}>{name} ›</button>
    <dialog ref={dialog} aria-label={label} onClose={() => setOpen(false)} onClick={event => event.stopPropagation()}
      className="m-auto max-h-[85dvh] w-[min(94vw,28rem)] overflow-y-auto rounded-2xl border border-[#2B3D58] bg-[#19283D] px-4 pb-4 text-left text-sm font-normal tracking-normal text-[#F8FAFC] normal-case shadow-2xl backdrop:bg-[#080D16]/80">
      <button type="button" className="ds-interactive sticky top-0 z-10 block min-h-11 w-full cursor-pointer bg-[#19283D] text-right font-semibold text-[#34D399] hover:text-emerald-200"
        onClick={() => dialog.current?.close()}>{t('common.close')} ×</button>
      {open && <SelectedSquad id={id} meta={meta} />}
    </dialog>
  </>
}
