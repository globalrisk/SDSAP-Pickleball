import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useLeague } from '../context/LeagueContext'
import { useSeason } from '../context/SeasonContext'
import { useBetData } from '../hooks/useBets'
import { useMatchPlayerMeta } from '../hooks/useMatchPlayerMeta'
import { useMatches } from '../hooks/useMatches'
import { usePlayerPool } from '../hooks/usePlayerPool'
import { usePersonalPlayer } from '../hooks/usePersonalPlayer'
import { useStandings } from '../hooks/useStandings'
import { buildPersonalTournament } from '../lib/personalTournament'
import { seasonMatchPlayers, type NamedPoolPlayer } from '../lib/playerMatches'
import { progress } from '../lib/matchFeed'
import { HomeFixtureCard } from './HomeFixtureCard'
import { PersonalTournamentDetails } from './PersonalTournamentDetails'
import { PlayerPicker } from './PlayerPicker'
import { PlayerAvatar } from './PlayerAvatar'
import { MatchFeed } from './MatchFeed'
import { Button, ButtonLink, EmptyPanel, ErrorPanel, LoadingPanel } from './ui'

const views = new Map<string, string>()
const offsets = new Map<string, number>()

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
    el.scrollLeft = offsets.get(scope) ?? 0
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
  return <div ref={rail} onScroll={e => offsets.set(scope, e.currentTarget.scrollLeft)}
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

function ProgressBar({ percent }: { percent: number }) {
  return <div aria-hidden="true" className="mt-2 h-1 overflow-hidden rounded-full bg-[#2B3D58]">
    <div className="h-full bg-[#34D399] motion-safe:transition-[width]" style={{ width: percent + '%' }} />
  </div>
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
  const preference = usePersonalPlayer(players, betData.account.data?.playerId)
  const options = useRef<HTMLDetailsElement>(null)
  const mine = preference.player?.id
  const scope = JSON.stringify([league.id, season?.id, mine])
  const [selection, setSelection] = useState<{ scope: string; id: string }>()
  const [open, setOpen] = useState<string>()
  const choices = [...preference.choices].sort((a,b) => Number(b.id === mine) - Number(a.id === mine)
    || a.name.localeCompare(b.name, i18n.language) || a.id.localeCompare(b.id))
  const selected = selection?.scope === scope ? selection.id : views.get(scope)
  const player = choices.find(p => p.id === selected) ?? choices[0]
  const names = new Map(choices.map(p => [p.id, p.name]))
  const details = new Map(pool.data?.map(p => [p.id, p]))
  if (isLoading || fixtures.isLoading || pool.isLoading) return <LoadingPanel label={t('common.loading')} />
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
    <details className="text-sm" ref={options}>
      <summary className="ds-interactive flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#2B3D58] bg-[#111C2E] px-3 py-2 text-[#B6C2D4] hover:bg-[#19283D]">
        <span className="grow">{t('feed.progress', overall)} · {overall.percent}%</span>
        <span className="font-semibold text-[#34D399]">{t(mine ? 'home.options' : 'personal.chooseName')} ▾</span>
      </summary>
      <label htmlFor="home-identity" className="text-sm">{t('personal.selectName')}</label>
      <PlayerPicker id="home-identity" players={preference.choices} personal={mine} value={mine ?? ''}
        onValueChange={id => {
          preference.selectPlayer(id)
          views.delete(JSON.stringify([league.id, season.id, id || undefined]))
          setSelection(undefined)
          setOpen(undefined)
          if (options.current) options.current.open = false
        }} />
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={preference.remember} onChange={e => preference.setRemember(e.target.checked)} />
        {t('personal.remember')}
      </label>
    </details>
    <ProgressBar percent={overall.percent} />
    <PlayerStoryStrip key={scope} scope={scope} players={choices} selected={player.id}
      avatars={new Map(pool.data?.map(p => [p.id,p.avatar_url]))}
      onSelect={id => {
        views.set(scope, id)
        setSelection({ scope, id })
        setOpen(undefined)
        window.scrollTo(0, 0)
      }} />
    <section aria-live="polite">
      <div className="flex items-center justify-between gap-2">
        <Link className="flex min-h-11 items-center text-xl font-bold [overflow-wrap:anywhere]" to={leaguePath('/players/' + player.id)}>{player.name}</Link>
        <Link className="flex min-h-11 shrink-0 items-center text-sm font-semibold text-[#34D399]" to={leaguePath('/standings')}>
          {t(team ? 'feed.teamRank' : 'feed.rank')} {rank ? '#' + rank : '—'} ›
        </Link>
      </div>
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <strong>{t('feed.rate', { rate: summary.played ? Math.round(summary.wins * 100 / summary.played) + '%' : '—' })}</strong>
        <span>{t('feed.record', summary)}</span><span>{t('feed.progress', personal)}</span>
      </div>
      <ProgressBar percent={personal.percent} />
    </section>
    {preference.playerId && !mine && <p>{t('personal.playerUnavailable')}</p>}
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
