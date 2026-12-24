import { useId, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { useSeason } from '../context/SeasonContext'
import { usePlayerPreference } from '../hooks/usePlayerPreference'
import { usePlayerRankings } from '../hooks/usePlayerRankings'
import { resolveSideHonor, useMatchPlayerMeta } from '../hooks/useMatchPlayerMeta'
import { HonorAnimation } from './HonorAnimation'
import { usePlayerPool } from '../hooks/usePlayerPool'
import { useStandings } from '../hooks/useStandings'
import { division, hasRank, usesRanked } from '../lib/ranked'
import { roundRating } from '../lib/ratings'
import { PlayerAvatar } from './PlayerAvatar'
import { RankCrest, finishes } from './RankCrest'

type View = 'standings' | 'ranked'

interface BoardRow {
  id: string
  memberIds?: string[]
  rank: number | null
  label: string
  record?: string
  value: ReactNode
  selected: boolean
  avatar?: ReactNode
  route?: string
}

export function HomeCompetition({compact=false}: {compact?:boolean} = {}) {
  const { t } = useTranslation()
  const { league } = useLeague()
  const { selectedSeason } = useSeason()
  const { playerId } = usePlayerPreference()
  const [view, setView] = useState<View>('standings')
  const id = useId()
  const rankedLabel = t(usesRanked(league.id) ? 'home.leagueRank' : 'rankings.title')

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const next = event.key === 'Home' ? 'standings' : event.key === 'End' ? 'ranked' : view === 'standings' ? 'ranked' : 'standings'
    setView(next)
    document.getElementById(`${id}-${next}`)?.focus()
  }

  const {leaguePath} = useLeague()
  if (compact) return <section className="min-w-0 rounded-xl border border-slate-800 p-3">
    <Link to={leaguePath('/standings')} className="flex min-h-11 items-center font-bold text-emerald-300">{t('home.openStandings')} ›</Link>
    <HomeStandings compact playerId={null} />
  </section>
  return <section id="home-tables"  tabIndex={-1} className="scroll-mt-32 min-w-0 rounded-2xl border border-slate-700/80 bg-[#0b111e] p-3" aria-label={t('home.competition')}>
    <div role="tablist" aria-label={t('home.competition')} className="grid grid-cols-2 gap-1 rounded-xl border border-slate-700/80 bg-slate-900/85 p-1">
      {(['standings', 'ranked'] as const).map(tab => <button key={tab} type="button" role="tab" id={`${id}-${tab}`}
        aria-selected={tab === view} aria-controls={`${id}-${tab}-panel`} tabIndex={tab === view ? 0 : -1}
        onClick={() => setView(tab)} onKeyDown={handleTabKey}
        className={`min-h-11 min-w-0 wrap-anywhere rounded-lg px-2 text-sm font-bold ${tab === view ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:bg-slate-800'}`}>
        {tab === 'standings' ? t('home.board') : rankedLabel}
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

function HomeStandings({ playerId, compact }: { playerId: string | null; compact?: boolean }) {
  const { t, i18n } = useTranslation()
  const { selectedSeason } = useSeason()
  const { leaguePath } = useLeague()
  const query = useStandings()
  const pool = usePlayerPool()
  const avatars = new Map(pool.data?.map(p => [p.id, p.avatar_url]))
  const roster = !query.mixerStandings.some(row => row.played) && !query.standings.some(row => row.played)
  const mixer = selectedSeason?.format === 'mixer'
  const duel = selectedSeason?.format === 'team_duel'
  const percent = new Intl.NumberFormat(i18n.language, { style: 'percent', maximumFractionDigits: 1 })
  const rows: BoardRow[] = mixer
    ? query.mixerStandings.map(row => ({
      id: row.playerId,
      rank: row.rank,
      label: row.name,
      avatar: <PlayerAvatar name={row.name} avatarUrl={avatars.get(row.playerId)} size="sm" />,
      record: `${row.wins}–${row.played - row.wins}`,
      value: row.played ? percent.format(row.wins / row.played) : '—',
      selected: row.playerId === playerId,
      route: leaguePath(`/players/${row.playerId}`),
    }))
    : query.standings.map(row => ({
      id: row.team.id,
      memberIds: row.players.map(player => player.poolPlayerId),
      rank: row.rank,
      label: row.team.name,
      record: `${row.wins}–${row.losses}`,
      value: row.points,
      selected: row.players.some(player => player.poolPlayerId === playerId),
      avatar: <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full ring-1 ring-white/25" style={{ backgroundColor: row.team.color || '#64748b' }} />,
    }))

  if (query.isLoading) return <BoardMessage>{t('common.loading')}</BoardMessage>
  if (query.isError) return <BoardMessage>{t('error.title')} <Link className="inline-flex min-h-11 items-center text-emerald-300 underline" to={leaguePath(duel ? '/live' : '/standings')}>{t('home.openStandings')}</Link></BoardMessage>
  if (!rows.length) return <BoardMessage>{t('standings.empty')}</BoardMessage>
  return <HomeBoard rows={compact ? rows.slice(0,3) : rows} firstColumn={t(mixer ? 'rankings.player' : 'standings.team')} valueColumn={t(mixer ? 'profile.winRate' : duel ? 'leagueDuel.gameWins' : 'standings.points')}
    roster={roster} moreLink={duel ? <Link to={leaguePath('/live')} className="inline-flex min-h-11 items-center text-sm font-semibold text-emerald-300 hover:underline">{t('leagueDuel.scoreboard')} ›</Link> : undefined} />
}

function HomeRankings({ playerId }: { playerId: string | null }) {
  const { t, i18n } = useTranslation()
  const { league, leaguePath } = useLeague()
  const rankings = usePlayerRankings()
  const ranked = usesRanked(league.id)
  const number = new Intl.NumberFormat(i18n.language)
  if (rankings.isLoading) return <BoardMessage>{t('common.loading')}</BoardMessage>
  if (rankings.isError) return <BoardMessage>{t('error.title')} <button type="button" onClick={() => void rankings.refetch()} className="min-h-11 font-semibold text-emerald-300 underline">{t('personal.retry')}</button></BoardMessage>

  const rows: BoardRow[] = (rankings.data ?? []).filter(row => row.status === 'active').map(row => {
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
  rows.sort((a, b) => Number(a.rank == null) - Number(b.rank == null))
  return <HomeBoard rows={rows} firstColumn={t('rankings.player')} valueColumn={t(ranked ? 'home.rankTier' : 'rankings.rating')} centerValue={ranked} />
}

function BoardMessage({ children }: { children: ReactNode }) {
  return <p role="status" className="px-1 py-4 text-sm text-slate-400">{children}</p>
}

function HomeBoard({ rows, firstColumn, valueColumn, centerValue = false, roster = false, moreLink }: {
  rows: BoardRow[]
  firstColumn: string
  valueColumn: string
  centerValue?: boolean
  roster?: boolean
  moreLink?: ReactNode
}) {
  const { t } = useTranslation()
  const selectedId = useId()
  const { honors } = useMatchPlayerMeta()
  const showRecord = !roster && rows[0]?.record != null
  const valueAlign = centerValue ? 'text-center' : 'text-right'
  return <>
    <div className="flex items-center justify-between text-xs font-semibold">
      {roster ? <p className="pt-2 text-slate-300">{t('home.roster')}</p> : null}
      {rows.findIndex(row => row.selected) >= 4 ? <a className="ml-auto inline-flex min-h-11 items-center text-emerald-300" href={`#${selectedId}`}>{t('home.jump')} ↓</a> : null}
    </div>
    <table className="mt-2 w-full table-fixed border-separate border-spacing-0 text-left text-sm">
      <thead className="text-xs text-slate-400">
        <tr>
          <th hidden={roster} scope="col" className="w-8 px-1 py-2 text-center"><span aria-hidden="true">#</span><span className="sr-only">{t('rankings.rank')}</span></th>
          <th scope="col" className="px-2 py-2 font-semibold">{firstColumn}</th>
          {showRecord ? <th scope="col" className="w-12 text-center">{t('home.record')}</th> : null}
          <th hidden={roster} scope="col" className={`${centerValue ? 'w-24' : 'w-16'} break-words px-2 py-2 font-semibold ${valueAlign}`}>{valueColumn}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(row => {
          const { portraits, fireStage } = resolveSideHonor(row.memberIds ?? [row.id], honors)
          return <tr key={row.id} id={row.selected ? selectedId : undefined} style={{ scrollMarginTop: 140 }} className={row.selected ? 'bg-emerald-500/10' : ''}>
            <td hidden={roster} className="border-t border-slate-800/80 px-1 py-3 text-center font-semibold text-slate-300 tabular-nums">{row.rank ?? '—'}</td>
            <th scope="row" className="relative isolate overflow-hidden border-t border-slate-800/80 px-2 py-2 font-semibold text-white">
              {portraits.length > 0 && <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex opacity-75">
                {portraits.map(portrait => <div key={portrait.kind} className="relative flex-1 overflow-hidden">
                  <HonorAnimation portrait={portrait} />
                </div>)}
              </div>}
              {fireStage !== 0 && <HonorAnimation fire={fireStage} overPortrait={portraits.length > 0} />}
              <div className="relative z-20 flex min-w-0 items-center gap-2 text-shadow-md text-shadow-black">{row.avatar}
                {row.route ? <Link to={row.route} className="inline-flex min-h-11 min-w-0 items-center wrap-anywhere hover:text-emerald-300">{row.label}</Link> : <span className="min-w-0 wrap-anywhere">{row.label}</span>}
                {row.route && honors.byPlayerId[row.id]?.streak && (
                  <span className="sr-only">{t('matchHonors.streak.detail', { count: honors.byPlayerId[row.id].streak?.count })}</span>
                )}
                {row.selected ? <span className="sr-only"> · {t('personal.you')}</span> : null}
              </div>
            </th>
            {showRecord ? <td className="border-t border-slate-800 text-center text-xs text-slate-300 tabular-nums">{row.record}</td> : null}
            <td hidden={roster} className={`border-t border-slate-800/80 px-2 py-2 font-bold text-emerald-300 tabular-nums ${valueAlign}`}>{row.value}</td>
          </tr>
        })}
      </tbody>
    </table>
    {moreLink}
  </>
}
