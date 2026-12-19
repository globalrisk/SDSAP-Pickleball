import { useId, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { useSeason } from '../context/SeasonContext'
import { usePlayerPreference } from '../hooks/usePlayerPreference'
import { usePlayerRankings } from '../hooks/usePlayerRankings'
import { useStandings } from '../hooks/useStandings'
import { division, hasRank, usesRanked } from '../lib/ranked'
import { roundRating } from '../lib/ratings'
import { PlayerAvatar } from './PlayerAvatar'
import { RankCrest, finishes } from './RankCrest'

type View = 'standings' | 'ranked'

interface BoardRow {
  id: string
  rank: number | null
  label: string
  value: ReactNode
  selected: boolean
  avatar?: ReactNode
  route?: string
}

export function HomeCompetition() {
  const { t } = useTranslation()
  const { league } = useLeague()
  const { selectedSeason } = useSeason()
  const { playerId } = usePlayerPreference()
  const [view, setView] = useState<View>('standings')
  const id = useId()
  const rankedLabel = t(usesRanked(league.id) ? 'rankings.rankedTab' : 'rankings.title')

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const next = event.key === 'Home' ? 'standings' : event.key === 'End' ? 'ranked' : view === 'standings' ? 'ranked' : 'standings'
    setView(next)
    document.getElementById(`${id}-${next}`)?.focus()
  }

  return <section className="min-w-0 rounded-2xl border border-slate-700/80 bg-[#0b111e] p-3" aria-label={t('home.competition')}>
    <div role="tablist" aria-label={t('home.competition')} className="grid grid-cols-2 gap-1 rounded-xl border border-slate-700/80 bg-slate-900/85 p-1">
      {(['standings', 'ranked'] as const).map(tab => <button key={tab} type="button" role="tab" id={`${id}-${tab}`}
        aria-selected={tab === view} aria-controls={`${id}-${tab}-panel`} tabIndex={tab === view ? 0 : -1}
        onClick={() => setView(tab)} onKeyDown={handleTabKey}
        className={`min-h-11 min-w-0 wrap-anywhere rounded-lg px-2 text-sm font-bold ${tab === view ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:bg-slate-800'}`}>
        {tab === 'standings' ? t('standings.title') : rankedLabel}
      </button>)}
    </div>
    <div role="tabpanel" id={`${id}-standings-panel`} aria-labelledby={`${id}-standings`} tabIndex={0} hidden={view !== 'standings'}>
      {view === 'standings' ? <HomeStandings key={selectedSeason?.id} playerId={playerId} /> : null}
    </div>
    <div role="tabpanel" id={`${id}-ranked-panel`} aria-labelledby={`${id}-ranked`} tabIndex={0} hidden={view !== 'ranked'}>
      {view === 'ranked' ? <HomeRankings playerId={playerId} /> : null}
    </div>
  </section>
}

function HomeStandings({ playerId }: { playerId: string | null }) {
  const { t, i18n } = useTranslation()
  const { selectedSeason } = useSeason()
  const { leaguePath } = useLeague()
  const query = useStandings()
  const mixer = selectedSeason?.format === 'mixer'
  const duel = selectedSeason?.format === 'team_duel'
  const percent = new Intl.NumberFormat(i18n.language, { style: 'percent', maximumFractionDigits: 1 })
  const rows: BoardRow[] = mixer
    ? query.mixerStandings.map(row => ({
      id: row.playerId,
      rank: row.rank,
      label: row.name,
      value: row.played ? percent.format(row.wins / row.played) : '—',
      selected: row.playerId === playerId,
      route: leaguePath(`/players/${row.playerId}`),
    }))
    : query.standings.map(row => ({
      id: row.team.id,
      rank: row.rank,
      label: row.team.name,
      value: row.points,
      selected: row.players.some(player => player.poolPlayerId === playerId),
      avatar: <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full ring-1 ring-white/25" style={{ backgroundColor: row.team.color || '#64748b' }} />,
    }))

  if (query.isLoading) return <BoardMessage>{t('common.loading')}</BoardMessage>
  if (query.isError) return <BoardMessage>{t('error.title')} <Link className="inline-flex min-h-11 items-center text-emerald-300 underline" to={leaguePath(duel ? '/live' : '/standings')}>{t('home.openStandings')}</Link></BoardMessage>
  if (!rows.length) return <BoardMessage>{t('standings.empty')}</BoardMessage>
  return <HomeBoard rows={rows} firstColumn={t(mixer ? 'rankings.player' : 'standings.team')} valueColumn={t(mixer ? 'profile.winRate' : duel ? 'leagueDuel.gameWins' : 'standings.points')}
    limit={4} expandLabel={t('home.showStandings')} moreLink={duel ? <Link to={leaguePath('/live')} className="inline-flex min-h-11 items-center text-sm font-semibold text-emerald-300 hover:underline">{t('leagueDuel.scoreboard')} ›</Link> : undefined} />
}

function HomeRankings({ playerId }: { playerId: string | null }) {
  const { t, i18n } = useTranslation()
  const { league, leaguePath } = useLeague()
  const rankings = usePlayerRankings()
  const ranked = usesRanked(league.id)
  const number = new Intl.NumberFormat(i18n.language)
  if (rankings.isLoading) return <BoardMessage>{t('common.loading')}</BoardMessage>
  if (rankings.isError) return <BoardMessage>{t('error.title')} <button type="button" onClick={() => void rankings.refetch()} className="min-h-11 font-semibold text-emerald-300 underline">{t('personal.retry')}</button></BoardMessage>

  const rows: BoardRow[] = (rankings.data ?? []).filter(row => row.status === 'active' && (row.rank != null || row.id === playerId)).map(row => {
    const progress = row.rank != null && ranked && hasRank(row.ranked) ? row.ranked : undefined
    const tier = progress ? division(progress.rp, i18n.language) : undefined
    return {
      id: row.id,
      rank: row.rank,
      label: row.name,
      selected: row.id === playerId,
      route: leaguePath(`/players/${row.id}`),
      avatar: <PlayerAvatar name={row.name} avatarUrl={row.avatarUrl} size="sm" />,
      value: tier && progress ? <span data-home-rank-crest className="flex flex-col items-center gap-0.5">
        <RankCrest score={progress.rp} className="size-10 drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)]" />
        <span className="text-[11px] leading-tight font-bold" style={{ color: finishes[tier.index][0] }}>{tier.label}</span>
      </span> : ranked ? <span className="text-xs font-medium text-slate-400">{t('me.unranked')}</span>
        : row.rank == null ? '—' : number.format(roundRating(row.rating)),
    }
  })
  if (!rows.length) return <BoardMessage>{t('home.noRankings')}</BoardMessage>
  return <HomeBoard rows={rows} firstColumn={t('rankings.player')} valueColumn={t(ranked ? 'home.rankTier' : 'rankings.rating')} centerValue={ranked} limit={3}
    expandLabel={t('home.showRankings')} moreLink={<Link to={leaguePath('/rankings')} className="inline-flex min-h-11 items-center text-sm font-semibold text-emerald-300 hover:underline">{t('rankings.title')} ›</Link>} />
}

function BoardMessage({ children }: { children: ReactNode }) {
  return <p role="status" className="px-1 py-4 text-sm text-slate-400">{children}</p>
}

function HomeBoard({ rows, firstColumn, valueColumn, centerValue = false, limit, expandLabel, moreLink }: {
  rows: BoardRow[]
  firstColumn: string
  valueColumn: string
  centerValue?: boolean
  limit: number
  expandLabel: string
  moreLink?: ReactNode
}) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const tableId = useId()
  const visible = expanded ? rows : rows.filter((row, index) => index < limit || row.selected)
  const valueAlign = centerValue ? 'text-center' : 'text-right'
  return <>
    <table id={tableId} className="mt-2 w-full table-fixed border-separate border-spacing-0 text-left text-sm">
      <thead className="text-xs text-slate-400">
        <tr>
          <th scope="col" className="w-9 px-1 py-2 text-center"><span aria-hidden="true">#</span><span className="sr-only">{t('rankings.rank')}</span></th>
          <th scope="col" className="px-2 py-2 font-semibold">{firstColumn}</th>
          <th scope="col" className={`${centerValue ? 'w-24' : 'w-20'} break-words px-2 py-2 font-semibold ${valueAlign}`}>{valueColumn}</th>
        </tr>
      </thead>
      <tbody>
        {visible.map(row => <tr key={row.id} className={row.selected ? 'bg-emerald-500/10' : ''}>
          <td className="border-t border-slate-800/80 px-1 py-3 text-center font-semibold text-slate-300 tabular-nums">{row.rank ?? '—'}</td>
          <th scope="row" className="border-t border-slate-800/80 px-2 py-2 font-semibold text-white">
            <div className="flex min-w-0 items-center gap-2">{row.avatar}
              {row.route ? <Link to={row.route} className="inline-flex min-h-11 min-w-0 items-center wrap-anywhere hover:text-emerald-300">{row.label}</Link> : <span className="min-w-0 wrap-anywhere">{row.label}</span>}
              {row.selected ? <span className="sr-only"> · {t('personal.you')}</span> : null}
            </div>
          </th>
          <td className={`border-t border-slate-800/80 px-2 py-2 font-bold text-emerald-300 tabular-nums ${valueAlign}`}>{row.value}</td>
        </tr>)}
      </tbody>
    </table>
    {rows.length > limit || moreLink ? <div className="flex flex-wrap items-center justify-between gap-x-3 border-t border-slate-800/80 px-1">
      {rows.length > limit ? <button type="button" aria-expanded={expanded} aria-controls={tableId} onClick={() => setExpanded(!expanded)} className="min-h-11 text-sm font-semibold text-emerald-300 hover:underline">{expanded ? t('home.showLess') : expandLabel}</button> : null}
      {moreLink}
    </div> : null}
  </>
}
