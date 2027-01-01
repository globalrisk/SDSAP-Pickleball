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
import { useLeagueHolidayTheme } from '../features/holiday-theme/LeagueHolidayThemeContext'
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
  const { quietHonors } = useLeagueHolidayTheme()
  const { left, right, personal } = matchSides(match, feed.playerId)
  const expanded = feed.open === match.id
  const live = match.live_status === 'playing' && match.status === 'scheduled'
  const leftHonor = resolveSideHonor(left.ids, feed.honors)
  const rightHonor = resolveSideHonor(right.ids, feed.honors)
  const decorated = !expanded && !quietHonors && (leftHonor.hasHonor || rightHonor.hasHonor)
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
              className={selected ? 'outline outline-offset-1 outline-ds-gold' : ''} />
            <span title={name} className={`truncate text-[13px] leading-5 sm:text-sm ${team.won ? 'font-bold' : 'font-semibold'} ${selected ? 'text-ds-gold-bright' : 'text-ds-text'}`}>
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
      className={expanded ? 'ds-hex-frame overflow-hidden rounded-2xl border border-ds-gold/65 bg-ds-header shadow-[0_16px_34px_-14px_rgba(200,170,110,0.32)] ring-1 ring-ds-gold/25' : undefined}
    >
      <button type="button" aria-expanded={expanded} onClick={() => feed.toggle(match.id)}
        data-match-honor={decorated || undefined}
        className={`ds-interactive relative isolate grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 overflow-hidden px-3 py-2.5 text-sm sm:gap-3 sm:px-4 ${
          expanded
            ? 'rounded-none border-b border-ds-gold/45 bg-ds-elevated hover:bg-ds-secondary active:bg-ds-secondary-active'
            : `ds-card-surface rounded-lg border border-ds-gold/28 hover:border-ds-gold/65 hover:bg-ds-elevated active:bg-ds-secondary ${personal && !feed.home ? 'bg-ds-accent-surface' : 'bg-ds-surface'}`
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
        {decorated && <span aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-ds-bg/45" />}
        {side(left)}
        <span className={`flex min-w-12 max-w-24 flex-col items-center wrap-anywhere text-center font-[var(--font-display)] font-bold tabular-nums ${decorated ? 'rounded-md bg-ds-bg/85 px-1.5 py-1' : ''} ${result === 'win' ? 'text-ds-accent-soft' : result ? 'text-[#F87171]' : 'text-ds-gold-bright'}`}>
          {match.status === 'scheduled'
            ? live ? <span className="rounded border border-ds-accent/55 bg-emerald-950/80 px-2 py-0.5 text-[11px] font-bold tracking-wide text-ds-accent-soft uppercase shadow-[0_0_10px_rgba(46,229,165,0.3)]">{t('personal.playing')} {match.live_court_number != null && t('live.court', { number: match.live_court_number })}</span>
              : <span className="ds-hex-vs px-2.5 py-0.5 text-[10px]">vs</span>
            : match.status === 'completed' && left.score != null && right.score != null ? (
              <span className="whitespace-nowrap rounded border border-ds-gold/30 bg-[#060c17]/90 px-2 py-0.5 text-sm leading-tight shadow-[inset_0_1px_4px_rgba(0,0,0,0.75)]">
                {left.score} – {right.score}
              </span>
            ) : t('status.' + match.status)}
          {result && <span className="mt-0.5 block font-[var(--font-display)] text-[10px] tracking-wider uppercase leading-tight">{t('personal.' + result)}</span>}
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className={`mt-0.5 size-3 transition-transform ${expanded ? 'rotate-180 text-ds-gold-bright' : 'text-ds-gold/55'}`}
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
        <h2 className="mb-2.5 flex items-center gap-2.5 px-1 font-[var(--font-display)] text-xs font-bold uppercase tracking-widest text-ds-gold">
          <span className="flex shrink-0 items-center gap-2">
            <span aria-hidden="true" className="inline-block size-1.5 rotate-45 bg-ds-gold-bright shadow-[0_0_6px_var(--color-ds-gold)]" />
            <span>{t(status === 'scheduled' ? 'feed.unplayed' : 'status.' + status)}</span>
          </span>
          <span aria-hidden="true" className="h-px flex-1 bg-gradient-to-r from-ds-gold/45 via-ds-gold/15 to-transparent" />
          <span className="rounded border border-ds-gold/45 bg-[#08101e] px-2 py-0.5 text-xs font-bold text-ds-gold-bright tabular-nums">{rows.length}</span>
        </h2>
        <div className="space-y-2">
          {rows.map(match => <CompactMatchRow key={match.id} match={match} feed={props} />)}
        </div>
      </section> : null
    })}
  </div>
}
