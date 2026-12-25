import { resolveSideHonor } from '../hooks/useMatchPlayerMeta'
import type { RankingHonors } from '../lib/rankingHonors'
import { HomeSideEffects } from './HomeFixtureCard'
import { MatchCardTrim, MatchHonorBackdrop } from './MatchHonorFx'
import { useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { MatchWithTeams } from '../types'
import { useStandings } from '../hooks/useStandings'
import { useSeason } from '../context/SeasonContext'
import { matchFeed, matchSides } from '../lib/matchFeed'

interface Props {
  matches: MatchWithTeams[]
  visible: MatchWithTeams[]
  playerId?: string
  names: Map<string,string>
  honors: RankingHonors
  home?: boolean
  open?: string | null
  toggle: (id: string) => void
  details: (match: MatchWithTeams) => ReactNode
}

function CompactMatchRow({ match, feed }: { match: MatchWithTeams; feed: Props }) {
  const { t } = useTranslation()
  const { left, right, personal } = matchSides(match, feed.playerId)
  const expanded = feed.open === match.id
  const live = match.live_status === 'playing' && match.status === 'scheduled'
  const leftHonor = resolveSideHonor(left.ids, feed.honors)
  const rightHonor = resolveSideHonor(right.ids, feed.honors)
  const decorated = !expanded && (leftHonor.hasHonor || rightHonor.hasHonor)
  const highlight = live || match.live_status === 'up_next'
  const result = personal && match.winner_team_id && match.status !== 'cancelled'
    ? left.won ? 'win' : 'loss' : null
  const side = (s: typeof left) => (
    <span className={`min-w-0 [overflow-wrap:anywhere] ${s.won ? 'font-bold' : 'font-medium'}`}>
      {s.ids.length ? s.ids.map(id => <span key={id} className="block">{feed.names.get(id) ?? t('personal.unknownPlayer')}</span>) : s.team.name}
    </span>
  )
  return (
    <div id={'match-' + match.id} data-scroll-row={match.id} data-match-id={match.id}
      data-home-match={feed.home ? match.id : undefined} tabIndex={-1}>
      <button type="button" aria-expanded={expanded} onClick={() => feed.toggle(match.id)}
        data-match-honor={decorated || undefined}
        className={`ds-interactive relative isolate grid overflow-hidden ${decorated ? 'min-h-20 rounded-xl bg-[#111C2E] text-[#F8FAFC]' : 'min-h-12'} w-full grid-cols-[1fr_auto_1fr] items-center gap-2 px-2 py-2 text-sm hover:bg-white/5 ${personal && !feed.home ? 'bg-emerald-400/10' : ''}`}>
        {decorated && (feed.home ? (
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 grid grid-cols-2">
            {[leftHonor, rightHonor].map((honor, index) => (
              <span key={index} className="relative isolate overflow-hidden">
                <HomeSideEffects honor={honor} right={index === 1} highlight={highlight} status={match.status} />
              </span>
            ))}
          </span>
        ) : (
          <>
            <MatchHonorBackdrop left={leftHonor} right={rightHonor} inline />
            <MatchCardTrim left={leftHonor} right={rightHonor} />
          </>
        ))}
        <span className="min-w-0 text-left drop-shadow-md">{side(left)}</span>
        <span className={`min-w-16 max-w-24 text-center font-bold tabular-nums ${decorated ? 'rounded-lg bg-[#080D16]/85 px-1 py-1' : ''} ${result === 'win' ? 'text-[#34D399]' : result ? 'text-[#F87171]' : ''}`}>
          {match.status === 'scheduled'
            ? live ? <span className="text-xs text-[#34D399]">{t('personal.playing')} {match.live_court_number != null && t('live.court', { number: match.live_court_number })}</span>
              : <span className="text-xs text-[#B6C2D4]">vs</span>
            : match.status === 'completed' && left.score != null && right.score != null ? <>{left.score} – {right.score}</> : t('status.' + match.status)}
          {result && <span className="block text-[11px] leading-tight">{t('personal.' + result)}</span>}
        </span>
        <span className="min-w-0 text-right drop-shadow-md">{side(right)}</span>
      </button>
      {expanded && <div role="region" aria-label={t('personal.matchDetails')} className="py-2">{feed.details(match)}</div>}
    </div>
  )
}

export function MatchFeed(props: Props) {
  const { t } = useTranslation()
  const { selectedSeason } = useSeason()
  const { standings } = useStandings()
  const groups = useMemo(() => matchFeed(props.matches, standings, selectedSeason), [props.matches, standings, selectedSeason])
  const ids = new Set(props.visible.map(m => m.id))
  return <div className="space-y-6">
    {Object.entries(groups).map(([status, group]) => {
      const rows = group.filter(m => ids.has(m.id))
      return rows.length ? <section key={status}>
        <h2 className="mb-1 flex items-center justify-between px-2 text-base font-bold">
          {t(status === 'scheduled' ? 'feed.unplayed' : 'status.' + status)}
          <span className="text-sm font-medium text-[#B6C2D4]">{rows.length}</span>
        </h2>
        <div className="divide-y divide-[#2B3D58]">
          {rows.map(match => <CompactMatchRow key={match.id} match={match} feed={props} />)}
        </div>
      </section> : null
    })}
  </div>
}
