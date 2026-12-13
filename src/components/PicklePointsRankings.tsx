import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { usePickleLeaderboard } from '../hooks/usePicklePoints'
import { usePlayerPool } from '../hooks/usePlayerPool'
import { fetchPickleContributions } from '../lib/picklePointsApi'
import { formatPicklePoints } from '../lib/picklePoints'
import { ErrorState } from './Layout'
import { PlayerAvatar } from './PlayerAvatar'
import { useLeague } from '../context/LeagueContext'
import { useAuth } from '../context/AuthContext'
import { PicklePayoutForm } from './PicklePayoutForm'

function PlayerContributions({ playerId }: { playerId: string }) {
  const { t } = useTranslation()
  const { league } = useLeague()
  const history = useQuery({ queryKey: ['pickle-points', 'contributions', league.id, playerId], queryFn: () => fetchPickleContributions(league.id, playerId), refetchOnWindowFocus: 'always' })
  if (history.isLoading) return <p className="p-3 text-sm text-slate-300">{t('common.loading')}</p>
  if (history.error) return <ErrorState message={history.error.message} />
  return <ul className="mt-2 space-y-2 border-t border-slate-800 pt-3 text-xs text-slate-300">
    {!history.data?.length ? <li>{t('pickle.noContributions')}</li> : history.data.map((item) => <li key={item.season_id} className="flex flex-wrap justify-between gap-2">
      <span>{item.league_name} · {item.season_name} · {item.team_name}</span><span className="font-semibold text-emerald-300">{formatPicklePoints(item.amount)}</span>
    </li>)}
  </ul>
}

export function PicklePointsRankings() {
  const { t } = useTranslation()
  const { isAdmin, user } = useAuth()
  const { league } = useLeague()
  const rankings = usePickleLeaderboard()
  const pool = usePlayerPool()
  const avatarById = new Map((pool.data ?? []).map((p) => [p.id, p.avatar_url ?? null]))
  const [expanded, setExpanded] = useState<string | null>(null)
  const [payoutPlayer, setPayoutPlayer] = useState<string | null>(null)
  if (rankings.isLoading) return <p className="text-sm text-slate-300">{t('common.loading')}</p>
  if (rankings.error) return <ErrorState message={rankings.error.message} />
  return <div>
    <p className="mb-4 rounded-xl border border-emerald-400/25 bg-emerald-950/40 px-3.5 py-2.5 text-sm text-emerald-100">{t('pickle.leagueHelp')}</p>
    {!rankings.data?.length ? <p className="text-sm text-slate-400">{t('rankings.empty')}</p> : <ol className="overflow-hidden rounded-xl border border-slate-700/75 bg-[#0b111e] text-slate-100 shadow-lg">
      {rankings.data.map((player) => <li key={player.id} className="border-b border-slate-800/80 p-4 last:border-0">
        <button type="button" aria-expanded={expanded === player.id} aria-controls={`pickle-history-${player.id}`} onClick={() => setExpanded((prev) => prev === player.id ? null : player.id)} className="flex min-h-11 w-full items-center gap-3 rounded-lg text-left transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400">
          <span className="min-w-8 text-sm font-bold text-emerald-400">#{player.rank}</span>
          <PlayerAvatar name={player.name} avatarUrl={avatarById.get(player.id)} size="sm" tone="dark" />
          <span className="min-w-0 flex-1 break-words text-sm font-semibold text-slate-100">{player.name}{player.status === 'inactive' ? <span className="ml-2 text-xs font-normal text-slate-400">{t('rankings.inactive')}</span> : null}<span className="block text-xs font-normal text-slate-400">{t('pickle.viewContributions')}</span></span>
          <span className="shrink-0 text-sm font-bold tabular-nums text-emerald-300 sm:text-base">{formatPicklePoints(player.balance)}</span>
        </button>
        <div id={`pickle-history-${player.id}`} hidden={expanded !== player.id}>
          {expanded === player.id ? <PlayerContributions playerId={player.id} /> : null}
          {isAdmin && user && (expanded === player.id || payoutPlayer === player.id) ? <>
            <button type="button" aria-expanded={payoutPlayer === player.id} aria-controls={`pickle-payout-${player.id}`}
              onClick={() => setPayoutPlayer((prev) => prev === player.id ? null : player.id)}
              className="mt-2 min-h-11 rounded-lg border border-emerald-400/40 bg-emerald-950/50 px-3 text-sm font-bold text-emerald-200 hover:bg-emerald-900/50">
              {t('picklePayout.title')}
            </button>
            <div id={`pickle-payout-${player.id}`} hidden={payoutPlayer !== player.id} className="mt-2 rounded-xl bg-white p-3 text-slate-900">
              {payoutPlayer === player.id ? <PicklePayoutForm key={`${league.id}:${user.id}:${player.id}`} player={player} adminId={user.id} /> : null}
            </div>
          </> : null}
        </div>
      </li>)}
    </ol>}
    <p className="mt-3 text-xs text-slate-400">{t('pickle.displayHelp')}</p>
  </div>
}
