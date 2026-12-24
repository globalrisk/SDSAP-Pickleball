import { useTranslation } from 'react-i18next'
import { TeamNameWithPlayers } from './TeamNameWithPlayers'
import type { StandingRow } from '../types'

interface StandingsTableProps {
  rows: StandingRow[]
  compact?: boolean
}

function getPodiumStyles(rank: number, points: number) {
  if (points <= 0) {
    return {
      row: '',
      rankBadge: 'border border-slate-700 bg-slate-800/80 text-slate-300',
    }
  }
  if (rank === 1) {
    return {
      row: 'bg-amber-950/25 ring-1 ring-amber-400/45 border-amber-400/40',
      rankBadge: 'border border-amber-300/60 bg-amber-400/20 text-amber-200',
    }
  }
  if (rank === 2) {
    return {
      row: 'bg-slate-800/45 ring-1 ring-slate-400/40 border-slate-500/50',
      rankBadge: 'border border-slate-300/50 bg-slate-400/20 text-slate-100',
    }
  }
  if (rank === 3) {
    return {
      row: 'bg-orange-950/25 ring-1 ring-orange-400/40 border-orange-400/35',
      rankBadge: 'border border-orange-300/50 bg-orange-500/20 text-orange-200',
    }
  }
  return {
    row: '',
    rankBadge: 'border border-slate-700 bg-slate-800/80 text-slate-300',
  }
}

function StandingCard({
  row,
  compact,
}: {
  row: StandingRow
  compact: boolean
}) {
  const { t } = useTranslation()
  const podium = getPodiumStyles(row.rank, row.points)

  return (
    <div data-scroll-row={row.team.id} data-members={row.players.map(p=>p.poolPlayerId).join(" ")}
      className={`flex items-center justify-between rounded-xl border border-slate-700/80 bg-[#0b111e] px-4 py-3 shadow-md ${podium.row}`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${podium.rankBadge}`}
        >
          {row.rank}
        </span>
        <div className="min-w-0 flex-1">
          <TeamNameWithPlayers
            name={row.team.name}
            color={row.team.color}
            players={row.players}
          />
          <p className="mt-0.5 pl-5 text-xs text-slate-400">
            {compact
              ? t('standings.record', { wins: row.wins, losses: row.losses })
              : t('standings.recordWithPlayed', {
                  wins: row.wins,
                  losses: row.losses,
                  played: row.played,
                })}
          </p>
        </div>
      </div>
      <div className="ml-3 shrink-0 text-right">
        <p className="text-xl font-bold text-emerald-300">{row.points}</p>
        <p className="text-[10px] uppercase tracking-wide text-slate-500">
          {t('common.pts')}
        </p>
      </div>
    </div>
  )
}

export function StandingsTable({ rows, compact = false }: StandingsTableProps) {
  const { t } = useTranslation()

  if (rows.length === 0) {
    return (
      <p className="py-4 text-center text-sm text-slate-400">{t('standings.empty')}</p>
    )
  }

  return (
    <>
      <div className="space-y-2 md:hidden">
        {rows.map((row) => (
          <StandingCard key={row.team.id} row={row} compact={compact} />
        ))}
      </div>

      <div className="hidden overflow-x-auto rounded-xl border border-slate-700/80 bg-[#0b111e] shadow-xl md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-900/80 text-left text-xs uppercase tracking-wide text-slate-400">
              <th className="px-4 py-3 font-semibold">#</th>
              <th className="px-4 py-3 font-semibold">{t('standings.team')}</th>
              {!compact && (
                <th className="px-4 py-3 text-center font-semibold">
                  {t('standings.played')}
                </th>
              )}
              <th className="px-4 py-3 text-center font-semibold">
                {t('standings.wins')}
              </th>
              <th className="px-4 py-3 text-center font-semibold">
                {t('standings.losses')}
              </th>
              <th className="px-4 py-3 text-center font-semibold">
                {t('standings.points')}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const podium = getPodiumStyles(row.rank, row.points)
              return (
                <tr data-scroll-row={row.team.id} data-members={row.players.map(p=>p.poolPlayerId).join(" ")}
                  key={row.team.id}
                  className={`border-b border-slate-800/80 last:border-0 ${podium.row}`}
                >
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${podium.rankBadge}`}
                    >
                      {row.rank}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <TeamNameWithPlayers
                      name={row.team.name}
                      color={row.team.color}
                      players={row.players}
                    />
                  </td>
                  {!compact && (
                    <td className="px-4 py-3 text-center text-slate-300">{row.played}</td>
                  )}
                  <td className="px-4 py-3 text-center text-slate-300">{row.wins}</td>
                  <td className="px-4 py-3 text-center text-slate-300">{row.losses}</td>
                  <td className="px-4 py-3 text-center font-bold text-emerald-300">
                    {row.points}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}
