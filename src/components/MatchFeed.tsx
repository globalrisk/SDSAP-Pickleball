import { PlayerAvatar } from './PlayerAvatar'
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
  players: ReadonlyMap<string, { avatar_url?: string | null }>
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
  const side = (team: typeof left, mirrored = false) => (
    <span className={`flex min-w-0 flex-col gap-1.5 ${mirrored ? 'text-right' : 'text-left'}`}>
      {team.ids.length ? team.ids.map(id => {
        const name = feed.names.get(id) ?? t('personal.unknownPlayer')
        const selected = id === feed.playerId
        return (
          <span key={id} className={`flex min-w-0 items-center gap-1.5 ${mirrored ? 'flex-row-reverse' : ''}`}>
            <PlayerAvatar name={name} avatarUrl={feed.players.get(id)?.avatar_url} size="xs"
              className={selected ? 'outline outline-offset-1 outline-[#34D399]' : ''} />
            <span title={name} className={`truncate text-[13px] leading-5 sm:text-sm ${team.won ? 'font-bold' : 'font-semibold'} ${selected ? 'text-[#6EE7B7]' : 'text-[#F8FAFC]'}`}>
              {name}
            </span>
          </span>
        )
      }) : <span className="wrap-anywhere font-semibold">{team.team.name}</span>}
    </span>
  )
  return (
    <div
      id={'match-' + match.id}
      data-scroll-row={match.id}
      data-match-id={match.id}
      data-home-match={feed.home ? match.id : undefined}
      data-expanded={expanded || undefined}
      tabIndex={-1}
      className={expanded ? 'overflow-hidden rounded-2xl border border-[#34D399]/65 bg-[#0B1422] shadow-[0_12px_30px_-14px_rgba(52,211,153,0.35)] ring-1 ring-[#34D399]/20' : undefined}
    >
      <button type="button" aria-expanded={expanded} onClick={() => feed.toggle(match.id)}
        data-match-honor={decorated || undefined}
        className={`ds-interactive relative isolate grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 overflow-hidden px-2.5 py-2.5 text-sm sm:gap-3 sm:px-4 ${
          expanded
            ? 'rounded-none border-b border-[#34D399]/35 bg-[#122638] hover:bg-[#173047] active:bg-[#1C3A55]'
            : `rounded-xl hover:bg-[#19283D] active:bg-[#263750] ${personal && !feed.home ? 'bg-emerald-400/10' : 'bg-[#111C2E]'}`
        }`}>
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
        {decorated && <span aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[#080D16]/45" />}
        {side(left)}
        <span className={`flex min-w-8 max-w-20 flex-col items-center wrap-anywhere text-center font-bold tabular-nums ${decorated ? 'rounded-lg bg-[#080D16]/85 px-1 py-1' : ''} ${result === 'win' ? 'text-[#34D399]' : result ? 'text-[#F87171]' : ''}`}>
          {match.status === 'scheduled'
            ? live ? <span className="text-xs text-[#34D399]">{t('personal.playing')} {match.live_court_number != null && t('live.court', { number: match.live_court_number })}</span>
              : <span className="text-xs text-[#B6C2D4]">vs</span>
            : match.status === 'completed' && left.score != null && right.score != null ? <>{left.score} – {right.score}</> : t('status.' + match.status)}
          {result && <span className="block text-[11px] leading-tight">{t('personal.' + result)}</span>}
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className={`mt-0.5 size-3 transition-transform ${expanded ? 'rotate-180 text-[#34D399]' : 'text-[#64748B]'}`}
          >
            <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        {side(right, true)}
      </button>
      {expanded && <div role="region" aria-label={t('personal.matchDetails')} className="p-2">{feed.details(match)}</div>}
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
        <h2 className="mb-2 flex items-center justify-between px-2 text-base font-bold">
          {t(status === 'scheduled' ? 'feed.unplayed' : 'status.' + status)}
          <span className="text-sm font-medium text-[#B6C2D4]">{rows.length}</span>
        </h2>
        <div className="space-y-2">
          {rows.map(match => <CompactMatchRow key={match.id} match={match} feed={props} />)}
        </div>
      </section> : null
    })}
  </div>
}
