import { useTranslation } from 'react-i18next'
import { useLeagueHolidayTheme } from '../features/holiday-theme/LeagueHolidayThemeContext'
import { TeamNameWithPlayers } from './TeamNameWithPlayers'
import type { StandingRow } from '../types'
import { EmptyPanel } from './ui'

interface StandingsTableProps {
  rows: StandingRow[]
  compact?: boolean
}

function getPodiumStyles(rank: number, points: number, quiet = false) {
  if (points <= 0) {
    return {
      row: '',
      rankBadge: 'border border-ds-border-elevated bg-ds-elevated text-ds-muted',
    }
  }
  if (quiet) {
    return {
      row: rank === 1 ? 'border-ds-accent/50' : '',
      rankBadge:
        rank === 1
          ? 'border border-ds-accent/55 bg-ds-elevated text-ds-accent-soft'
          : 'border border-ds-border-subtle bg-ds-elevated text-ds-text',
    }
  }
  if (rank === 1) {
    return {
      row: 'ds-hex-frame bg-gradient-to-r from-[#241c10] via-[#131a29] to-[#0e1726]',
      rankBadge: 'border border-[#f0e6d2]/85 bg-gradient-to-b from-[#d9b86c] via-[#b0873b] to-[#6e501f] text-[#0b0e14] shadow-[0_0_12px_rgba(200,170,110,0.55)]',
    }
  }
  if (rank === 2) {
    return {
      row: 'border-slate-300/45 bg-gradient-to-r from-[#1c2638] via-[#111c2d] to-[#0e1726]',
      rankBadge: 'border border-slate-200/80 bg-gradient-to-b from-[#e2e8f0] via-[#94a3b8] to-[#475569] text-[#090d16]',
    }
  }
  if (rank === 3) {
    return {
      row: 'border-orange-400/45 bg-gradient-to-r from-[#261710] via-[#131a29] to-[#0e1726]',
      rankBadge: 'border border-orange-300/75 bg-gradient-to-b from-[#f0a56b] via-[#b86730] to-[#6e3814] text-[#0c0a09]',
    }
  }
  return {
    row: '',
    rankBadge: 'border border-ds-gold/30 bg-ds-elevated text-ds-gold-bright',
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
  const { quietHonors } = useLeagueHolidayTheme()
  const podium = getPodiumStyles(row.rank, row.points, quietHonors)

  return (
    <div
      data-scroll-row={row.team.id}
      data-members={row.players.map(p => p.poolPlayerId).join(' ')}
      className={`ds-card-surface flex items-center justify-between gap-3 rounded-lg border border-ds-gold/28 bg-ds-surface p-3.5 ${podium.row}`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-md font-[var(--font-display)] text-sm font-bold tabular-nums ${podium.rankBadge}`}
        >
          #{row.rank}
        </span>
        <div className="min-w-0 flex-1">
          <TeamNameWithPlayers
            name={row.team.name}
            color={row.team.color}
            players={row.players}
          />
          <p className="mt-1.5 pl-5 text-xs font-medium text-ds-muted tabular-nums">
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
      <div className="ds-hex-stat-tile shrink-0 px-3 py-2 text-right">
        <p className="font-[var(--font-display)] text-2xl leading-none font-bold text-ds-accent-soft tabular-nums">{row.points}</p>
        <p className="mt-1 font-[var(--font-display)] text-[10px] font-bold tracking-widest text-ds-gold uppercase">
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
