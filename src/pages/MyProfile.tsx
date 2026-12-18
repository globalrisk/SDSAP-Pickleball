import { usesRanked } from '../lib/ranked'
import { useMemo, type ComponentProps, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { useLeague } from '../context/LeagueContext'
import { useSeason } from '../context/SeasonContext'
import { useMyPlayerAccount } from '../hooks/useBets'
import { usePlayerPool } from '../hooks/usePlayerPool'
import { usePlayerProfile } from '../hooks/usePlayerProfile'
import { useMatches } from '../hooks/useMatches'
import { useTournamentRealtime } from '../hooks/useTournamentRealtime'
import { PROFILE_TABS, profileTab, rankedSeasonStats, selectedSeasonStats, statsScope, type ProfileTab, type StatsScope } from '../lib/myProfile'
import { roundRating } from '../lib/ratings'
import { MyAccountSettings } from '../components/MyAccountSettings'
import { MyProfileMatches } from '../components/MyProfileMatches'
import { MyProfilePoints } from '../components/MyProfilePoints'
import { ProfileStatCard } from '../components/ProfileStatCard'
import { ProfileFunStats } from '../components/ProfileFunStats'
import { ProfileRivalries } from '../components/ProfileRivalries'
import { PlayerTitleBadge } from '../components/PlayerTitleBadge'
import { PlayerProfileHero } from '../components/PlayerProfileHero'
import { RatingHistoryChart } from '../components/RatingHistoryChart'
import { ErrorState, LoadingState, PageHeader } from '../components/Layout'
import type { PlayerProfile, PoolPlayer } from '../types'

function Retry({ onRetry, message }: { onRetry: () => void; message: string }) {
  const { t } = useTranslation()
  return <div><ErrorState message={message} /><button type="button" onClick={onRetry} className="mt-2 min-h-11 rounded-lg px-3 text-sm font-bold text-emerald-300 underline focus-visible:ring-2 focus-visible:ring-emerald-400">{t('me.retry')}</button></div>
}

export function MyProfilePage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { league } = useLeague()
  const account = useMyPlayerAccount()
  const pool = usePlayerPool()
  const [params, setParams] = useSearchParams()
  const tab = profileTab(params.get('tab'))
  const member = pool.data?.find(player => player.id === account.data?.playerId)
  const showRankedProgress = Boolean(member) && (tab === 'overview' || tab === 'stats')
  const selectTab = (next: ProfileTab) => setParams(previous => { const nextParams = new URLSearchParams(previous); nextParams.set('tab', next); return nextParams })
  let content: ReactNode
  if (tab === 'settings') {
    content = <>
      {account.isError ? <Retry message={t('me.accountError')} onRetry={() => void account.refetch()} /> : account.isLoading ? <p role="status" className="mb-3 text-sm text-slate-400">{t('common.loading')}</p> : null}
      <MyAccountSettings key={user?.id} playerId={account.data?.playerId} playerName={account.data?.name} avatarUrl={account.data?.avatarUrl} isLeagueMember={!!member} />
    </>
  } else if (account.isLoading) content = <LoadingState />
  else if (account.isError) content = <Retry message={t('me.accountError')} onRetry={() => void account.refetch()} />
  else if (!account.data) content = <IdentityNotice message={t('me.unlinkedHelp')} />
  else if (pool.isLoading) content = <LoadingState />
  else if (pool.isError) content = <Retry message={t('me.membershipError')} onRetry={() => void pool.refetch()} />
  else if (!member) content = <IdentityNotice message={t('me.nonMember', { league: league.name })} />
  else content = <MemberProfile key={`${league.id}:${user?.id}:${member.id}`} member={member} players={pool.data ?? []} tab={tab} />
  const ProfileHero = showRankedProgress ? MyRankedProfileHero : PlayerProfileHero
  return <div>
    {account.data ? (
      <ProfileHero
        playerId={member?.id}
        name={account.data.name}
        avatarUrl={account.data.avatarUrl}
        subtitle={league.name}
        showRankedProgress={showRankedProgress}
        extraActions={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="text-xs font-semibold text-slate-300">{t('me.linked')}</p>
            {tab !== 'settings' ? (
              <button
                type="button"
                onClick={() => selectTab('settings')}
                className="text-xs font-semibold text-emerald-300 underline underline-offset-2 hover:text-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                {account.data.avatarUrl ? t('me.changePhoto') : t('me.addPhoto')}
              </button>
            ) : null}
          </div>
        }
      />
    ) : (
      <PageHeader title={t('me.title')} subtitle={league.name} />
    )}
    <nav aria-label={t('me.menu')} className="mb-5 grid grid-cols-5 gap-1 rounded-xl border border-slate-700/80 bg-[#0b111e] p-1">
      {PROFILE_TABS.map(item => <button key={item} type="button" aria-current={tab === item ? 'page' : undefined} onClick={() => selectTab(item)} className={`min-h-11 min-w-0 break-words rounded-lg px-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-1 focus-visible:ring-offset-[#0b111e] sm:px-3 sm:text-sm ${tab === item ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}>{t(`me.tabs.${item}`)}</button>)}
    </nav>
    {content}
  </div>
}

function MyRankedProfileHero(props: ComponentProps<typeof PlayerProfileHero>) {
  const { data } = usePlayerProfile(props.playerId)
  return <PlayerProfileHero {...props} ranked={data?.ranked} rank={data?.rank} title={data?.title} personalId={props.playerId} />
}

function IdentityNotice({ message }: { message: string }) {
  return <p className="rounded-xl border border-amber-400/35 bg-amber-950/40 p-5 text-sm leading-relaxed text-amber-200">{message}</p>
}

function MemberProfile({ member, players, tab }: { member: PoolPlayer; players: PoolPlayer[]; tab: ProfileTab }) {
  const { t } = useTranslation()
  const { activeSeason, selectedSeason, isLoading: seasonsLoading, isError: seasonsError } = useSeason()
  const {league} = useLeague()
  const profile = usePlayerProfile(member.id)
  const matches = useMatches()
  useTournamentRealtime(selectedSeason?.id)
  useTournamentRealtime(activeSeason?.id !== selectedSeason?.id && usesRanked(league.id) ? activeSeason?.id : undefined)
  const [params, setParams] = useSearchParams()
  const names = useMemo(() => new Map(players.map(player => [player.id, player.name])), [players])
  const seasonStats = useMemo(() => profile.data && selectedSeason && matches.data
    ? selectedSeasonStats(profile.data, selectedSeason.id, matches.data, names, selectedSeason.name) : null,
  [profile.data, selectedSeason, matches.data, names])
  const rankedStats = useMemo(() => profile.data?.ranked
    ? rankedSeasonStats(profile.data, profile.data.ranked.q, names) : null,
  [profile.data, names])
  if (tab === 'points') return <MyProfilePoints />
  if (profile.isLoading) return <LoadingState />
  if (profile.isError) return <Retry message={t('me.statsError')} onRetry={() => void profile.refetch()} />
  if (!profile.data) return null
  const data = profile.data
  const isRankedLeague = usesRanked(league.id)
  const hasRankedSeason = isRankedLeague && Boolean(data.ranked)
  const scope = statsScope(params.get('scope'), hasRankedSeason)
  const seasonal = scope === 'season'
  const showRatings = !data.ranked && !isRankedLeague
  const matchesView = (preview = false) => seasonsLoading || matches.isLoading ? <LoadingState /> : seasonsError ? <ErrorState message={t('me.seasonError')} /> : matches.isError ? <Retry message={t('me.matchesError')} onRetry={() => void matches.refetch()} /> : <MyProfileMatches profile={data} matches={matches.data ?? []} season={selectedSeason} names={names} preview={preview} showRatings={showRatings} />
  if (tab === 'matches') return matchesView()
  const stats = scope === 'season' ? seasonStats : scope === 'ranked' ? rankedStats : data
  const scopes: StatsScope[] = hasRankedSeason ? ['all', 'ranked', 'season'] : ['all', 'season']
  const scopeLabel = (item: StatsScope) => item === 'all'
    ? t('me.allTime')
    : item === 'ranked'
      ? t('me.rankedSeason')
      : t(isRankedLeague ? 'me.selectedTournament' : 'me.selectedSeason')
  const scopeDescription = scope === 'all'
    ? t('me.allTimeLeague')
    : scope === 'ranked'
      ? t('me.rankedSeasonNumber', { number: data.ranked!.q })
      : selectedSeason?.name
  return <div className="space-y-5">
    {member.status === 'inactive' ? <IdentityNotice message={t('me.inactive')} /> : null}
    {showRatings && <section className="rounded-xl border border-slate-700/80 bg-[#0b111e] p-5 shadow-md">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="font-bold text-white">{t('me.currentStanding')}</h2>{data.title ? <PlayerTitleBadge title={data.title} size="md" /> : null}</div>
      <div className="grid grid-cols-2 gap-3"><ProfileStatCard label={t('me.currentRating')} value={String(roundRating(data.rating))} /><ProfileStatCard label={t('me.currentRank')} value={data.rank == null ? t(data.provisional ? 'me.provisional' : 'me.unranked') : `#${data.rank}`} /></div>
    </section>}
    {tab === 'stats' ? <div className="flex flex-wrap items-center justify-between gap-3"><div role="group" aria-label={t('me.statsPeriod')} className="flex flex-wrap gap-2">{scopes.map(item => <button key={item} type="button" aria-pressed={scope === item} onClick={() => setParams(previous => { const next = new URLSearchParams(previous); next.set('scope', item); return next })} className={`min-h-11 rounded-lg px-3.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${scope === item ? 'bg-emerald-600 text-white' : 'border border-slate-700/80 bg-[#0b111e] text-slate-300 hover:bg-slate-800 hover:text-white'}`}>{scopeLabel(item)}</button>)}</div><p className="text-sm text-slate-400">{scopeDescription}</p></div> : <p className="text-sm font-semibold text-slate-400">{t('me.allTimeLeague')}</p>}
    {tab === 'stats' && seasonal && (!stats || matches.isError || seasonsError) ? matchesView() : <>
      <RecordStats showRatings={showRatings} stats={tab === 'overview' ? data : stats ?? data} seasonal={tab === 'stats' && seasonal} />
      {tab === 'stats' && stats ? <>
        {'forfeits' in stats ? <p className="text-xs text-slate-400">{t('me.forfeitsSeparate', { count: stats.forfeits })}</p> : null}
        <ProfileFunStats stats={showRatings ? stats.funStats : { ...stats.funStats, biggestSwing: null }} playerName={data.name} personal />
        <ProfileRivalries playerName={data.name} rivalries={stats.rivalries} />
        {showRatings && <section className="rounded-xl border border-slate-700/80 bg-[#0b111e] p-5 shadow-md"><h2 className="mb-3 text-lg font-bold text-white">{t('profile.historyTitle')}</h2><RatingHistoryChart key={`${member.id}:${seasonal ? selectedSeason?.id : 'all'}`} points={stats.history} /></section>}
      </> : null}
    </>}
    {tab === 'overview' ? matchesView(true) : null}
  </div>
}

function RecordStats({ stats, seasonal, showRatings }: { showRatings: boolean; stats: Pick<PlayerProfile, 'played' | 'wins' | 'losses' | 'winRate' | 'form' | 'funStats'> & { ratingDelta: number | null }; seasonal: boolean }) {
  const { t } = useTranslation()
  const delta = stats.ratingDelta == null ? null : roundRating(stats.ratingDelta)
  return <>
    <div className={`grid grid-cols-2 gap-3 ${showRatings ? 'sm:grid-cols-4' : 'sm:grid-cols-3'}`}>
      <ProfileStatCard label={t('me.matchesPlayed')} value={String(stats.played)} />
      <ProfileStatCard label={t('profile.record')} value={`${stats.wins}–${stats.losses}`} />
      <ProfileStatCard label={t('profile.winRate')} value={stats.played ? `${Math.round(stats.winRate * 100)}%` : '—'} />
      {showRatings && <ProfileStatCard label={t(seasonal ? 'me.seasonChange' : 'me.totalChange')} value={delta == null ? '—' : `${delta > 0 ? '+' : ''}${delta}`} accent={delta != null && delta > 0 ? 'up' : delta != null && delta < 0 ? 'down' : 'neutral'} />}
    </div>
    {showRatings && delta == null ? <p className="text-xs text-slate-400">{t('me.ratingUnavailable')}</p> : null}
    <section className="rounded-xl border border-slate-700/80 bg-[#0b111e] p-5 shadow-md"><h2 className="mb-3 font-bold text-white">{t('profile.formTitle')}</h2>
      {!stats.form.length ? <p className="text-sm text-slate-400">{t('profile.noMatches')}</p> : <div className="flex flex-wrap items-center gap-2">{stats.form.map((result, index) => <span key={index} className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white ${result === 'W' ? 'bg-emerald-600' : 'bg-rose-600'}`}>{result}</span>)}{stats.funStats.currentStreak ? <p className="ml-2 text-sm text-slate-400">{t(stats.funStats.currentStreak.result === 'W' ? 'profile.streakValueWin' : 'profile.streakValueLoss', { count: stats.funStats.currentStreak.count })}</p> : null}</div>}
    </section>
  </>
}
