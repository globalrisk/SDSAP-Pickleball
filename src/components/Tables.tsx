import { NavLink, Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { useSeason } from '../context/SeasonContext'
import { useMyPlayerAccount } from '../hooks/useBets'
import { useMatches } from '../hooks/useMatches'
import { usePlayerPool } from '../hooks/usePlayerPool'
import { usePersonalPlayer } from '../hooks/usePersonalPlayer'
import { seasonMatchPlayers } from '../lib/playerMatches'

export function Tables() {
  const { t } = useTranslation()
  const { leaguePath } = useLeague()
  const { selectedSeason } = useSeason()
  const account = useMyPlayerAccount()
  const matches = useMatches()
  const pool = usePlayerPool()
  const { player } = usePersonalPlayer(
    seasonMatchPlayers(matches.data ?? [], selectedSeason?.id, pool.data),
    account.data?.playerId,
  )
  const selector = player ? '[data-members~="' + CSS.escape(player.id) + '"]' : null
  function jump() {
    if (!selector) return
    const target = Array.from(document.querySelectorAll<HTMLElement>(selector)).find(
      (row) => row.getClientRects().length,
    )
    if (target) {
      target.tabIndex = -1
      target.focus({ preventScroll: true })
      target.scrollIntoView({ block: 'center' })
    }
  }
  return (
    <div className="tables">
      {selector && (
        <style>
          {'.tables ' +
            selector +
            '{outline:2px solid #34d399;outline-offset:-2px;background-color:#064e3b66}.tables:has(' +
            selector +
            ') .jump-position{display:block}'}
        </style>
      )}
      <nav
        aria-label={t('ux.tables')}
        className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-900 p-1 text-sm font-bold"
      >
        {(['/standings', '/rankings'] as const).map((path) => (
          <NavLink
            key={path}
            to={leaguePath(path)}
            className="grid min-h-11 place-items-center rounded-lg text-center aria-[current=page]:bg-emerald-700"
          >
            {t(path === '/standings' ? 'ux.tournament' : 'ux.rankings')}
          </NavLink>
        ))}
      </nav>
      <button className="jump-position hidden min-h-11 text-sm font-bold text-emerald-300" onClick={jump}>
        {t('ux.jump')} ↓
      </button>
      <Outlet />
    </div>
  )
}
