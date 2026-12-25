import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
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
import { seasonMatchPlayers, type NamedPoolPlayer } from '../lib/playerMatches'
import { progress } from '../lib/matchFeed'
import { HomeFixtureCard } from './HomeFixtureCard'
import { PersonalTournamentDetails } from './PersonalTournamentDetails'
import { Link } from 'react-router-dom'
import { PlayerAvatar } from './PlayerAvatar'
import { MatchFeed } from './MatchFeed'
import { Button, ButtonLink, EmptyPanel, ErrorPanel, LoadingPanel } from './ui'


function PlayerStoryStrip({ players, selected, avatars, onSelect, scope }: {
  players: NamedPoolPlayer[]
  selected: string
  avatars: Map<string,string | null | undefined>
  onSelect: (id: string) => void
  scope: string
}) {
  const rail = useRef<HTMLDivElement>(null)
  const [hidden, setHidden] = useState(false)
  useLayoutEffect(() => {
    const el = rail.current!
    const active = el.querySelector<HTMLElement>('[aria-pressed=true]')
    if (active) {
      const delta = active.getBoundingClientRect().left - el.getBoundingClientRect().left
      if (delta < 0 || delta + active.offsetWidth > el.clientWidth) el.scrollLeft += delta - (el.clientWidth - active.offsetWidth) / 2
    }
  }, [scope, selected, players.length])
  useEffect(() => {
    let last = window.scrollY
    function scroll() {
      const y = window.scrollY
      if (Math.abs(y - last) < 10 && y > 0) return
      setHidden(y > last && y > 80)
      last = y
    }
    window.addEventListener('scroll', scroll, { passive: true })
    return () => window.removeEventListener('scroll', scroll)
  }, [])
  return <div ref={rail}
    className={`[scrollbar-width:none] sticky top-[var(--league-header-height)] z-10 flex gap-1 overflow-x-auto bg-[#080D16] py-2 motion-safe:transition-opacity has-[:focus-visible]:pointer-events-auto has-[:focus-visible]:opacity-100 ${hidden ? 'pointer-events-none opacity-0' : ''}`}>
    {players.map(p => <button key={p.id} type="button" aria-label={p.name} aria-pressed={p.id === selected}
      className="flex w-16 shrink-0 flex-col items-center gap-1 py-1 text-xs" onClick={() => onSelect(p.id)}>
      <span className={`flex rounded-full p-0.5 ${p.id === selected ? 'ring-2 ring-[#34D399]' : ''}`}>
        <PlayerAvatar name={p.name} avatarUrl={avatars.get(p.id)} size="md" />
      </span>
      <span className={`w-full truncate font-medium ${p.id === selected ? 'text-[#6EE7B7]' : 'text-[#CBD5E1]'}`}>{p.name}</span>
    </button>)}
  </div>
}

function TournamentProgress({ done, total, percent }: ReturnType<typeof progress>) {
  const { t } = useTranslation()
  const { leaguePath } = useLeague()
  const segments = Math.min(total, 32)
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[#30455C] bg-[#111C2E] px-3 py-2.5">
      <div className="min-w-0 flex-1" role="progressbar" aria-label={t('live.progress')}
        aria-valuenow={percent} aria-valuetext={t('feed.progress', { done, total })}>
        <div className="flex items-baseline justify-between gap-1 tabular-nums">
          <span className="text-xs text-[#B6C2D4]">
            <strong className="text-lg text-white">{done}</strong> / {total} {t('ux.played')}
          </span>
          <span className="text-sm font-bold text-emerald-300">{percent}%</span>
        </div>
        <div className="mt-1 flex gap-0.5">
          {Array.from({ length: segments }, (_, index) => (
            <span key={index} className="h-2 flex-1 overflow-hidden rounded-sm bg-[#405571]">
              <span className="block h-full bg-emerald-400 motion-safe:transition-[width]"
                style={{ width: Math.max(0, Math.min(1, done * segments / total - index)) * 100 + '%' }} />
            </span>
          ))}
        </div>
      </div>
      <Link to={leaguePath('/me?tab=overview')} className="ds-interactive flex min-h-11 items-center gap-1.5 rounded-xl border border-[#4C627E] bg-[#263750] px-2.5 text-xs font-semibold hover:bg-[#304564]">
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="12" cy="7" r="4" />
          <path d="M4 21v-2a8 6 0 0 1 16 0v2" />
        </svg>
        {t('nav.account')} <span aria-hidden="true">›</span>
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
    <PlayerStoryStrip key={scope} scope={scope} players={choices} selected={player.id}
      avatars={new Map(pool.data?.map(p => [p.id,p.avatar_url]))}
      onSelect={id => {
        setSelection({ scope, id })
        setOpen(undefined)
        window.scrollTo(0, 0)
      }} />
    <TournamentRecap player={player} avatarUrl={details.get(player.id)?.avatar_url}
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
