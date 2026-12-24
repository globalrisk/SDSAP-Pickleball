import { useTranslation } from 'react-i18next'
import { TeamNameWithPlayers } from './TeamNameWithPlayers'
import type { StandingRow } from '../types'
import { EmptyPanel } from './ui'

interface StandingsTableProps {
  rows: StandingRow[]
  compact?: boolean
}

function getPodiumStyles(rank: number, points: number) {
  if (points <= 0) {
    return {
      row: '',
      rankBadge: 'border border-[#64748B]/60 bg-[#19283D] text-[#B6C2D4]',
    }
  }
  if (rank === 1) {
    return {
      row: 'bg-amber-950/25 border-amber-400/50',
      rankBadge: 'border border-amber-300/75 bg-amber-400/20 text-amber-100',
    }
  }
  if (rank === 2) {
    return {
      row: 'bg-[#19283D]/70 border-[#94A3B8]/50',
      rankBadge: 'border border-slate-300/60 bg-slate-300/20 text-[#F8FAFC]',
    }
  }
  if (rank === 3) {
    return {
      row: 'bg-orange-950/20 border-orange-400/45',
      rankBadge: 'border border-orange-300/60 bg-orange-500/20 text-orange-100',
    }
  }
  return {
    row: '',
    rankBadge: 'border border-[#64748B]/60 bg-[#19283D] text-[#B6C2D4]',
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
    <div
      data-scroll-row={row.team.id}
      data-members={row.players.map(p => p.poolPlayerId).join(' ')}
      className={`flex items-center justify-between gap-3 rounded-2xl border border-[#2B3D58] bg-[#111C2E] p-4 shadow-[0_10px_28px_-12px_rgba(2,6,23,0.72)] ${podium.row}`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold tabular-nums ${podium.rankBadge}`}
        >
          {row.rank}
        </span>
        <div className="min-w-0 flex-1">
          <TeamNameWithPlayers
            name={row.team.name}
            color={row.team.color}
            players={row.players}
          />
          <p className="mt-1.5 pl-5 text-xs font-medium text-[#B6C2D4] tabular-nums">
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
      <div className="shrink-0 rounded-xl border border-[#2B3D58] bg-[#0B1422] px-3 py-2 text-right">
        <p className="text-2xl leading-none font-extrabold text-[#34D399] tabular-nums">{row.points}</p>
        <p className="mt-1 text-[11px] font-semibold tracking-wider text-[#B6C2D4] uppercase">
          {t('common.pts')}
        </p>
      </div>
    </div>
  )
}

export function StandingsTable({ rows, compact = false }: StandingsTableProps) {
  const { t } = useTranslation()

  if (rows.length === 0) {
    return <EmptyPanel title={t('standings.empty')} />
  }

  return (
    <>
      <div className="space-y-3 md:hidden">
        {rows.map((row) => (
          <StandingCard key={row.team.id} row={row} compact={compact} />
        ))}
      </div>

      <div className="hidden overflow-x-auto rounded-2xl border border-[#2B3D58] bg-[#111C2E] shadow-[0_12px_32px_-12px_rgba(2,6,23,0.75)] md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#64748B]/45 bg-[#19283D] text-left text-xs font-bold tracking-wider text-[#B6C2D4] uppercase">
              <th className="w-16 px-4 py-3.5">#</th>
              <th className="px-4 py-3.5">{t('standings.team')}</th>
              {!compact && (
                <th className="px-4 py-3.5 text-center">
                  {t('standings.played')}
                </th>
              )}
              <th className="px-4 py-3.5 text-center">
                {t('standings.wins')}
              </th>
              <th className="px-4 py-3.5 text-center">
                {t('standings.losses')}
              </th>
              <th className="px-4 py-3.5 text-right">
                {t('standings.points')}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const podium = getPodiumStyles(row.rank, row.points)
              return (
                <tr
                  data-scroll-row={row.team.id}
                  data-members={row.players.map(p => p.poolPlayerId).join(' ')}
                  key={row.team.id}
                  className={`border-b border-[#2B3D58] transition-colors last:border-0 hover:bg-[#19283D]/55 ${podium.row}`}
                >
                  <td className="px-4 py-3.5">
                    <span
                      className={`inline-flex size-8 items-center justify-center rounded-xl text-sm font-extrabold tabular-nums ${podium.rankBadge}`}
                    >
                      {row.rank}
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    <TeamNameWithPlayers
                      name={row.team.name}
                      color={row.team.color}
                      players={row.players}
                    />
                  </td>
                  {!compact && (
                    <td className="px-4 py-3.5 text-center font-medium text-[#B6C2D4] tabular-nums">{row.played}</td>
                  )}
                  <td className="px-4 py-3.5 text-center font-semibold text-[#F8FAFC] tabular-nums">{row.wins}</td>
                  <td className="px-4 py-3.5 text-center font-medium text-[#B6C2D4] tabular-nums">{row.losses}</td>
                  <td className="px-4 py-3.5 text-right text-lg font-extrabold text-[#34D399] tabular-nums">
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
