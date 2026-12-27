import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TournamentRecap } from './TournamentRecap'
import { useLeague } from '../context/LeagueContext'
import { useSeason } from '../context/SeasonContext'
import { useBetData } from '../hooks/useBets'
import { useMatchPlayerMeta } from '../hooks/useMatchPlayerMeta'
import { useMatches } from '../hooks/useMatches'
import { usePlayerPool } from '../hooks/usePlayerPool'
import { useStandings } from '../hooks/useStandings'
import { buildPersonalTournament } from '../lib/personalTournament'
import { seasonMatchPlayers } from '../lib/playerMatches'
import { progress } from '../lib/matchFeed'
import { HomeFixtureCard } from './HomeFixtureCard'
import { PersonalTournamentDetails } from './PersonalTournamentDetails'
import { Link } from 'react-router-dom'
import { PlayerStoryStrip } from './PlayerStoryStrip'
import { MatchFeed } from './MatchFeed'
import { Button, ButtonLink, EmptyPanel, ErrorPanel, LoadingPanel } from './ui'

function TournamentProgress({ done, total, percent }: ReturnType<typeof progress>) {
  const { t } = useTranslation()
  const { leaguePath } = useLeague()
  const segments = Math.min(total, 32)
  return (
    <div data-holiday-card="" className="ds-card-surface ds-hex-frame flex items-center gap-3 rounded-lg border border-ds-gold/45 bg-ds-surface px-3.5 py-3">
      <div className="min-w-0 flex-1" role="progressbar" aria-label={t('live.progress')}
        aria-valuenow={percent} aria-valuetext={t('feed.progress', { done, total })}>
        <div className="flex items-baseline justify-between gap-1 tabular-nums">
          <span className="text-xs text-ds-muted">
            <strong className="font-[var(--font-display)] text-lg text-ds-gold-bright">{done}</strong> / {total} {t('ux.played')}
          </span>
          <span data-holiday-progress-pct="" className="font-[var(--font-display)] text-sm font-bold text-ds-accent-soft">{percent}%</span>
        </div>
        <div className="mt-1.5 flex gap-0.5 rounded border border-ds-gold/25 bg-[#050a14] p-1 shadow-[inset_0_2px_6px_rgba(0,0,0,0.8)]">
          {Array.from({ length: segments }, (_, index) => (
            <span key={index} className="h-2 flex-1 overflow-hidden rounded-[2px] bg-ds-secondary/65">
              <span data-holiday-progress-fill="" className="ds-hex-progress-fill block h-full bg-ds-accent motion-safe:transition-[width]"
                style={{ width: Math.max(0, Math.min(1, done * segments / total - index)) * 100 + '%' }} />
            </span>
          ))}
        </div>
      </div>
      <Link to={leaguePath('/me?tab=overview')} className="ds-interactive ds-btn-secondary flex min-h-11 items-center gap-1.5 rounded-md border border-ds-gold/55 bg-ds-secondary px-3 font-[var(--font-display)] text-xs font-bold tracking-wide uppercase text-ds-gold-bright hover:border-ds-gold-bright">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" className="text-ds-gold">
          <circle cx="12" cy="7" r="4" />
          <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
        </svg>
        {t('nav.account')} <span aria-hidden="true" className="text-ds-gold">›</span>
      </Link>
    </div>
  )
}

export function PersonalTournamentCard() {
  const { t, i18n } = useTranslation()
  const { league, leaguePath } = useLeague()
  const { selectedSeason: season, isLoading, isSelectedSeasonActive } = useSeason()
  const pool = usePlayerPool()
  const fixtures = useMatches()
  const meta = useMatchPlayerMeta()
  const betData = useBetData({ includeHistory: false })
  const { standings, mixerStandings } = useStandings()
  const matches = useMemo(() => (fixtures.data ?? []).filter(m => m.season_id === season?.id), [fixtures.data, season?.id])
  const players = useMemo(() => seasonMatchPlayers(matches, season?.id, pool.data, i18n.language),
    [matches, season?.id, pool.data, i18n.language])
  const mine = players.find(p => p.id === betData.account.data?.playerId)?.id
  const scope = JSON.stringify([league.id, season?.id, mine])
  const [selection, setSelection] = useState<{ scope: string; id: string }>()
  const [open, setOpen] = useState<string>()
  const choices = mine ? [...players].sort((a, b) => Number(b.id === mine) - Number(a.id === mine)) : players
  const selected = selection?.scope === scope ? selection.id : mine
  const player = choices.find(p => p.id === selected) ?? choices[0]
  const names = new Map(choices.map(p => [p.id, p.name]))
  const details = new Map(pool.data?.map(p => [p.id, p]))
  if (isLoading || betData.account.isLoading || fixtures.isLoading || pool.isLoading) return <LoadingPanel label={t('common.loading')} />
  if (fixtures.isError || pool.isError) return <ErrorPanel title={t('error.title')} message={t('personal.matchesError')}
    action={<Button onClick={() => { void fixtures.refetch(); void pool.refetch() }}>{t('workspace.retry')}</Button>} />
  if (!season || !player) return <EmptyPanel title={t('matches.empty')} />
  const summary = buildPersonalTournament(player.id, season.id, matches, [])
  const visible = [...summary.remainingMatches, ...summary.results]
  const overall = progress(matches)
  const personal = progress(visible)
  const individual = mixerStandings.find(r => r.playerId === player.id)
  const team = standings.find(r => r.players.some(p => p.poolPlayerId === player.id))
  const rank = individual?.rank ?? team?.rank
  return <div className="min-w-0 space-y-3">
    <TournamentProgress {...overall} />
    <PlayerStoryStrip key={scope} players={choices} selected={player.id}
      avatars={new Map(pool.data?.map(p => [p.id,p.avatar_url]))}
      onSelect={id => {
        setSelection({ scope, id })
        setOpen(undefined)
        window.scrollTo(0, 0)
      }} />
    <TournamentRecap player={player} avatarUrl={details.get(player.id)?.avatar_url}
      honors={meta.honors}
      rank={rank} teamRank={Boolean(team)} stats={summary} personal={personal} />
    <MatchFeed key={'feed:' + player.id} home players={details} honors={meta.honors} matches={matches} visible={visible} names={names} playerId={player.id}
      open={open} toggle={id => setOpen(open === id ? undefined : id)}
      details={match => <HomeFixtureCard match={match} names={names} players={details} playerId={player.id} viewerId={mine ?? null}
        playing={isSelectedSeasonActive && match.live_status === 'playing'} showLogin={isSelectedSeasonActive}
        meta={meta} betData={betData} pool={pool}
        footerAction={<ButtonLink variant="secondary" size="md" to={leaguePath('/matches?scope=all&match=' + encodeURIComponent(match.id))}>{t('personal.matchDetails')}</ButtonLink>} />} />
    {!visible.length && <EmptyPanel title={t('matches.empty')} />}
    {summary.played > 0 && !summary.remaining && player.id === mine &&
      <PersonalTournamentDetails key={'recap:' + player.id} player={player} season={season} matches={matches} />}
  </div>
}
