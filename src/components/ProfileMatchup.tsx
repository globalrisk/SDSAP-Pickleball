import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'

interface MatchupPlayer {
  id?: string
  name: string
  isYou?: boolean
}

export function ProfileMatchup({ pair, opponents, pairLabel, score }: {
  pair: MatchupPlayer[]
  opponents: MatchupPlayer[]
  pairLabel?: string
  score?: { yours: number; opponents: number } | null
}) {
  const { t } = useTranslation()
  return <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-3">
    <Pair players={pair} label={pairLabel ?? t('me.pair')} highlighted />
    <div className="self-center text-center">
      {score ? <p className="whitespace-nowrap text-xl font-black tabular-nums text-[#F8FAFC]" aria-label={t('me.scoreLabel', { yours: score.yours, opponents: score.opponents })}>
        {score.yours}<span aria-hidden="true" className="mx-1 text-[#64748B]">:</span>{score.opponents}
      </p> : <span className="text-[10px] font-black tracking-widest text-[#B6C2D4]" aria-label={t('personal.versus')}>VS</span>}
    </div>
    <Pair players={opponents} label={t('personal.opponents')} />
  </div>
}

function Pair({ players, label, highlighted = false }: { players: MatchupPlayer[]; label: string; highlighted?: boolean }) {
  const { t } = useTranslation()
  const { leaguePath } = useLeague()
  return <div className={`min-w-0 self-stretch rounded-xl border p-2.5 sm:p-3 ${highlighted ? 'border-[#34D399]/35 bg-[#0B2320]' : 'border-[#2B3D58] bg-[#111C2E]'}`}>
    <p className={`mb-2 text-[10px] font-bold uppercase tracking-wide ${highlighted ? 'text-[#34D399]' : 'text-[#B6C2D4]'}`}>{label}</p>
    <ul className="space-y-1.5">{players.length ? players.map((player, index) => <li key={player.id ?? `${player.name}-${index}`} className="text-[13px] font-semibold leading-5 text-[#F8FAFC] [overflow-wrap:anywhere]">
      {player.id ? <Link to={leaguePath(`/players/${player.id}`)} className="rounded underline-offset-2 hover:text-[#34D399] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]">{player.name}</Link> : player.name}
      {player.isYou ? <span className="ml-1.5 inline-block rounded bg-[#34D399] px-1.5 py-0.5 align-middle text-[9px] font-bold leading-none text-[#052E24]">{t('personal.you')}</span> : null}
    </li>) : <li className="text-xs text-[#B6C2D4]">{t('personal.unknownPlayer')}</li>}</ul>
  </div>
}
