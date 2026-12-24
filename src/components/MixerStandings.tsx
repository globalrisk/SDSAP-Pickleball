import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useLeague } from '../context/LeagueContext'
import type { MixerStanding } from '../lib/mixerStandings'

export function MixerStandings({ rows }: { rows: MixerStanding[] }) {
  const { t, i18n } = useTranslation()
  const { leaguePath } = useLeague()
  const percent = new Intl.NumberFormat(i18n.language, { style: 'percent', maximumFractionDigits: 1 })
  const average = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 })
  if (!rows.length) return <p className="text-sm text-slate-400">{t('standings.empty')}</p>

  return (
    <ol className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-[#0b111e]">
      {rows.map(row => (
        <li data-scroll-row={row.playerId} data-members={row.playerId} key={row.playerId}>
          <Link
            to={leaguePath(`/players/${row.playerId}`)}
            className="grid min-h-11 grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-2 px-3 py-3 text-sm hover:bg-slate-800"
          >
            <span className={row.rank === 1 ? 'font-black text-amber-300' : 'font-bold text-slate-300'}>
              {row.rank ?? '—'}
            </span>
            <span className="break-words font-bold text-white">{row.name}</span>
            <span className="text-right font-bold tabular-nums text-emerald-300">
              {row.played ? percent.format(row.wins / row.played) : t('mixerResults.unranked')}
            </span>
            {row.played > 0 && (
              <span className="col-span-2 col-start-2 mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums text-slate-300">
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
