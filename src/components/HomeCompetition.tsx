import { useId, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { useSeason } from '../context/SeasonContext'
import { useLeagueHolidayTheme } from '../features/holiday-theme/LeagueHolidayThemeContext'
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
import { Button, ButtonLink, Card, SectionHeader, SegmentedControl } from './ui'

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

export function HomeCompetition({ compact = false }: { compact?: boolean } = {}) {
  const { t } = useTranslation()
  const { league, leaguePath } = useLeague()
  const { selectedSeason } = useSeason()
  const { playerId } = usePlayerPreference()
  const [view, setView] = useState<View>('standings')
  const id = useId()
  const rankedLabel = t(usesRanked(league) ? 'home.leagueRank' : 'rankings.title')

  if (compact) {
    return (
      <Card as="section" tone="default" className="space-y-4">
        <SectionHeader
          title={t('standings.title')}
          className="mb-0"
          action={
            <ButtonLink to={leaguePath('/standings')} variant="secondary" size="md" showArrow>
              {t('home.openStandings')}
            </ButtonLink>
          }
        />
        <HomeStandings compact playerId={null} />
      </Card>
    )
  }

  return (
    <Card
      as="section"
      id="home-tables"
      tabIndex={-1}
      tone="default"
      className="scroll-mt-32 space-y-4"
      aria-label={t('home.competition')}
    >
      <SegmentedControl<View>
        mode="tabs"
        ariaLabel={t('home.competition')}
        value={view}
        onValueChange={setView}
        options={[
          { value: 'standings', label: t('home.board'), id: `${id}-standings`, controls: `${id}-standings-panel` },
          { value: 'ranked', label: rankedLabel, id: `${id}-ranked`, controls: `${id}-ranked-panel` },
        ]}
      />
      <div role="tabpanel" id={`${id}-standings-panel`} aria-labelledby={`${id}-standings`} tabIndex={0} hidden={view !== 'standings'}>
        {view === 'standings' ? <HomeStandings key={selectedSeason?.id} playerId={playerId} /> : null}
      </div>
      <div role="tabpanel" id={`${id}-ranked-panel`} aria-labelledby={`${id}-ranked`} tabIndex={0} hidden={view !== 'ranked'}>
        {view === 'ranked' ? <HomeRankings playerId={playerId} /> : null}
      </div>
    </Card>
  )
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
  if (query.isError) {
    return (
      <BoardMessage>
        {t('error.title')}{' '}
        <ButtonLink variant="tertiary" size="md" to={leaguePath(duel ? '/live' : '/standings')}>
          {t('home.openStandings')}
        </ButtonLink>
      </BoardMessage>
    )
  }
  if (!rows.length) return <BoardMessage>{t('standings.empty')}</BoardMessage>
  return (
    <HomeBoard
      rows={compact ? rows.slice(0, 3) : rows}
      firstColumn={t(mixer ? 'rankings.player' : 'standings.team')}
      valueColumn={t(mixer ? 'profile.winRate' : duel ? 'leagueDuel.gameWins' : 'standings.points')}
      roster={roster}
      moreLink={
        duel ? (
          <div className="pt-3">
            <ButtonLink to={leaguePath('/live')} variant="secondary" size="md" showArrow>
              {t('leagueDuel.scoreboard')}
            </ButtonLink>
          </div>
        ) : undefined
      }
    />
  )
}

function HomeRankings({ playerId }: { playerId: string | null }) {
  const { t, i18n } = useTranslation()
  const { league, leaguePath } = useLeague()
  const rankings = usePlayerRankings()
  const ranked = usesRanked(league)
  const number = new Intl.NumberFormat(i18n.language)
  if (rankings.isLoading) return <BoardMessage>{t('common.loading')}</BoardMessage>
  if (rankings.isError) {
    return (
      <BoardMessage>
        {t('error.title')}{' '}
        <Button variant="tertiary" size="md" onClick={() => void rankings.refetch()}>
          {t('personal.retry')}
        </Button>
      </BoardMessage>
    )
  }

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
      value: tier && progress ? (
        <span data-home-rank-crest className="flex flex-col items-center gap-0.5">
          <RankCrest score={progress.rp} className="size-10 drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)]" />
          <span className="text-[11px] leading-tight font-bold" style={{ color: finishes[tier.index][0] }}>{tier.label}</span>
        </span>
      ) : ranked ? (
        <span className="text-xs font-medium text-[#B6C2D4]">{t('me.unranked')}</span>
      ) : row.rank == null ? '—' : number.format(roundRating(row.rating)),
    }
  })
  if (!rows.length) return <BoardMessage>{t('home.noRankings')}</BoardMessage>
  rows.sort((a, b) => Number(a.rank == null) - Number(b.rank == null))
  return <HomeBoard rows={rows} firstColumn={t('rankings.player')} valueColumn={t(ranked ? 'home.rankTier' : 'rankings.rating')} centerValue={ranked} />
}

function BoardMessage({ children }: { children: ReactNode }) {
  return <p role="status" className="px-1 py-4 text-sm text-[#B6C2D4]">{children}</p>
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
  const { quietHonors } = useLeagueHolidayTheme()
  const selectedId = useId()
  const { honors } = useMatchPlayerMeta()
  const showRecord = !roster && rows[0]?.record != null
  const valueAlign = centerValue ? 'text-center' : 'text-right'
  return (
    <>
      <div className="flex items-center justify-between text-xs font-semibold">
        {roster ? <p className="pt-1 text-[#B6C2D4]">{t('home.roster')}</p> : null}
        {rows.findIndex(row => row.selected) >= 4 ? (
          <a
            className="ds-interactive ml-auto inline-flex min-h-11 items-center rounded-xl px-2 text-sm font-semibold text-[#34D399] underline underline-offset-4 hover:bg-[#19283D]"
            href={`#${selectedId}`}
          >
            {t('home.jump')} ↓
          </a>
        ) : null}
      </div>
      <div className="overflow-hidden border-y border-[#2B3D58]">
        <table className="w-full table-fixed border-separate border-spacing-0 text-left text-sm">
          <thead>
            <tr className="bg-[#19283D] text-xs font-semibold text-[#B6C2D4]">
              <th hidden={roster} scope="col" className="w-10 border-b border-[#64748B]/40 px-2 py-2.5 text-center">
                <span aria-hidden="true">#</span>
                <span className="sr-only">{t('rankings.rank')}</span>
              </th>
              <th scope="col" className="border-b border-[#64748B]/40 px-2.5 py-2.5">{firstColumn}</th>
              {showRecord ? <th scope="col" className="w-14 border-b border-[#64748B]/40 text-center">{t('home.record')}</th> : null}
              <th hidden={roster} scope="col" className={`${centerValue ? 'w-24' : 'w-16'} border-b border-[#64748B]/40 break-words px-2.5 py-2.5 ${valueAlign}`}>
                {valueColumn}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => {
              const { portraits, fireStage } = resolveSideHonor(row.memberIds ?? [row.id], honors)
              return (
                <tr
                  key={row.id}
                  id={row.selected ? selectedId : undefined}
                  style={{ scrollMarginTop: 140 }}
                  className={row.selected ? 'bg-[#34D399]/12 shadow-[inset_3px_0_0_#34D399]' : row.route ? 'hover:bg-[#19283D]/55' : ''}
                >
                  <td hidden={roster} className="border-t border-[#2B3D58] px-2 py-3 text-center text-sm font-extrabold text-[#F8FAFC] tabular-nums">
                    {row.rank ?? '—'}
                  </td>
                  <th scope="row" className="relative isolate overflow-hidden border-t border-[#2B3D58] px-2.5 py-2 font-semibold text-[#F8FAFC]">
                    {!quietHonors && portraits.length > 0 && (
                      <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex opacity-75">
                        {portraits.map(portrait => (
                          <div key={portrait.kind} className="relative flex-1 overflow-hidden">
                            <HonorAnimation portrait={portrait} />
                          </div>
                        ))}
                      </div>
                    )}
                    {!quietHonors && fireStage !== 0 && <HonorAnimation fire={fireStage} overPortrait={portraits.length > 0} />}
                    <div className={`relative z-20 flex min-w-0 items-center gap-2 ${quietHonors ? '' : 'text-shadow-md text-shadow-black'}`}>
                      {row.avatar}
                      {row.route ? (
                        <Link
                          to={row.route}
                          className="ds-interactive group inline-flex min-h-11 min-w-0 flex-1 items-center gap-1 wrap-anywhere text-[#F8FAFC] hover:text-[#34D399]"
                        >
                          <span className="min-w-0 truncate underline-offset-4 group-hover:underline">{row.label}</span>
                          <svg aria-hidden="true" className="size-3.5 shrink-0 text-[#B6C2D4] group-hover:text-[#34D399]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.25}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                          </svg>
                        </Link>
                      ) : (
                        <span className="min-w-0 wrap-anywhere">{row.label}</span>
                      )}
                      {row.route && honors.byPlayerId[row.id]?.streak && (
                        <span className="sr-only">{t('matchHonors.streak.detail', { count: honors.byPlayerId[row.id].streak?.count })}</span>
                      )}
                      {row.selected ? <span className="sr-only"> · {t('personal.you')}</span> : null}
                    </div>
                  </th>
                  {showRecord ? (
                    <td className="border-t border-[#2B3D58] text-center text-xs font-medium text-[#B6C2D4] tabular-nums">
                      {row.record}
                    </td>
                  ) : null}
                  <td hidden={roster} className={`border-t border-[#2B3D58] px-2.5 py-2 text-base font-extrabold text-[#34D399] tabular-nums ${valueAlign}`}>
                    {row.value}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {moreLink}
    </>
  )
}
