import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useLeague } from '../context/LeagueContext'
import type { MixerStanding } from '../lib/mixerStandings'
import { EmptyPanel } from './ui'

export function MixerStandings({ rows }: { rows: MixerStanding[] }) {
  const { t, i18n } = useTranslation()
  const { leaguePath } = useLeague()
  const percent = new Intl.NumberFormat(i18n.language, { style: 'percent', maximumFractionDigits: 1 })
  const average = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 })
  if (!rows.length) return <EmptyPanel title={t('standings.empty')} />

  return (
    <ol className="divide-y divide-[#2B3D58] overflow-hidden rounded-2xl border border-[#2B3D58] bg-[#111C2E] shadow-[0_10px_28px_-12px_rgba(2,6,23,0.72)]">
      {rows.map(row => (
        <li data-scroll-row={row.playerId} data-members={row.playerId} key={row.playerId}>
          <Link
            to={leaguePath(`/players/${row.playerId}`)}
            className="ds-interactive group grid min-h-14 grid-cols-[2.25rem_minmax(0,1fr)_auto_1.25rem] items-center gap-x-2.5 px-4 py-3.5 text-sm hover:bg-[#19283D] active:bg-[#263750]/80"
          >
            <span className={`inline-flex size-8 items-center justify-center rounded-xl border text-sm font-extrabold tabular-nums ${row.rank === 1 ? 'border-amber-300/75 bg-amber-400/20 text-amber-100' : 'border-[#64748B]/60 bg-[#19283D] text-[#B6C2D4]'}`}>
              {row.rank ?? '—'}
            </span>
            <span className="break-words text-base font-bold text-[#F8FAFC] group-hover:text-[#34D399]">{row.name}</span>
            <span className="text-right text-base font-extrabold tabular-nums text-[#34D399]">
              {row.played ? percent.format(row.wins / row.played) : t('mixerResults.unranked')}
            </span>
            <svg aria-hidden="true" className="size-4 shrink-0 text-[#B6C2D4] group-hover:text-[#34D399]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.25}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
            {row.played > 0 && (
              <span className="col-span-3 col-start-2 mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium tabular-nums text-[#B6C2D4]">
                <span>{t('standings.recordWithPlayed', { played: row.played, wins: row.wins, losses: row.played - row.wins })}</span>
                <span>{t('mixerResults.margin', { value: average.format(row.difference / row.played) })}</span>
                <span>{t('mixerResults.scored', { value: average.format(row.pointsFor / row.played) })}</span>
              </span>
            )}
          </Link>
        </li>
      ))}
    </ol>
  )
}
