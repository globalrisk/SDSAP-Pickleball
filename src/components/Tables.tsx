import { Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { useSeason } from '../context/SeasonContext'
import { useMyPlayerAccount } from '../hooks/useBets'
import { useMatches } from '../hooks/useMatches'
import { usePlayerPool } from '../hooks/usePlayerPool'
import { usePersonalPlayer } from '../hooks/usePersonalPlayer'
import { seasonMatchPlayers } from '../lib/playerMatches'
import { Button, SegmentedNav } from './ui'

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
    <div className="tables space-y-5">
      {selector && (
        <style>
          {'.tables ' +
            selector +
            '{box-shadow:inset 4px 0 0 #34d399;outline:1px solid rgba(52,211,153,0.7);outline-offset:-1px;background-color:rgba(16,185,129,0.16)}.tables:has(' +
            selector +
            ') .jump-position{display:inline-flex}'}
        </style>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedNav
          ariaLabel={t('ux.tables')}
          className="w-full sm:max-w-md"
          items={[
            { to: leaguePath('/standings'), label: t('ux.tournament') },
            { to: leaguePath('/rankings'), label: t('ux.rankings') },
          ]}
        />
        <Button
          variant="secondary"
          size="md"
          className="jump-position hidden w-full sm:w-auto"
          onClick={jump}
        >
          {t('ux.jump')} ↓
        </Button>
      </div>
      <Outlet />
    </div>
  )
}
