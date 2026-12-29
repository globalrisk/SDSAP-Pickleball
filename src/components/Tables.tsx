import { useRef } from 'react'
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
  const containerRef = useRef<HTMLDivElement>(null)
  const { player, playerId } = usePersonalPlayer(
    seasonMatchPlayers(matches.data ?? [], selectedSeason?.id, pool.data),
    account.data?.playerId,
  )
  const targetPlayerId = player?.id ?? playerId
  const selector = targetPlayerId ? '[data-members~="' + CSS.escape(targetPlayerId) + '"]' : null
  function jump() {
    if (!selector) return
    const root = containerRef.current ?? document
    const target = Array.from(root.querySelectorAll<HTMLElement>(selector)).find(
      (row) => row.getClientRects().length,
    )
    if (target) {
      if (target.tabIndex < 0) target.tabIndex = -1
      target.focus({ preventScroll: true })
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      target.scrollIntoView({ block: 'center', behavior: reducedMotion ? 'auto' : 'smooth' })
    }
  }
  return (
    <div ref={containerRef} className="tables space-y-5">
      {selector && (
        <style>
          {'.tables ' +
            selector +
            ':not([data-podium-card]){box-shadow:inset 4px 0 0 #34d399;outline:1px solid rgba(52,211,153,0.7);outline-offset:-1px;background-color:rgba(16,185,129,0.16)}.tables ' +
            selector +
            '[data-podium-card]:not([data-is-me="true"]){outline:2px solid rgba(52,211,153,0.85);outline-offset:2px}.tables:has(' +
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
