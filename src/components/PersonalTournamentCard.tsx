import { useId, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { useSeason } from '../context/SeasonContext'
import { useBetData } from '../hooks/useBets'
import { useMatchPlayerMeta } from '../hooks/useMatchPlayerMeta'
import type { MatchWithTeams } from '../types'
import { useMatches } from '../hooks/useMatches'
import { usePlayerPool } from '../hooks/usePlayerPool'
import { usePersonalPlayer } from '../hooks/usePersonalPlayer'
import { matchBettingStatus } from '../lib/matchBetting'
import { buildPersonalTournament } from '../lib/personalTournament'
import { seasonMatchPlayers } from '../lib/playerMatches'
import { buildTournamentView } from '../lib/tournamentMode'
import { HomeFixtureCard } from './HomeFixtureCard'
import { PersonalTournamentDetails } from './PersonalTournamentDetails'
import { PlayerPicker } from './PlayerPicker'

export function PersonalTournamentCard({ overview }: { overview?: (id?: string) => React.ReactNode } = {}) {
  const { t, i18n } = useTranslation()
  const { leaguePath } = useLeague()
  const { selectedSeason: season, isLoading: seasonLoading, isSelectedSeasonActive } = useSeason()
  const pool = usePlayerPool()
  const fixtures = useMatches()
  const selectId = useId()
  const [options, setOptions] = useState(false)
  const meta = useMatchPlayerMeta()
  const betData = useBetData({ includeHistory: false })
  const players = useMemo(
    () => seasonMatchPlayers(fixtures.data ?? [], season?.id, pool.data ?? [], i18n.language),
    [fixtures.data, season?.id, pool.data, i18n.language],
  )
  const preference = usePersonalPlayer(players, betData.account.data?.playerId)
  const { player } = preference
  const matchList = fixtures.data ?? []
  const summary = player && season ? buildPersonalTournament(player.id, season.id, matchList, []) : null
  const tournament = buildTournamentView(matchList)
  const playing = isSelectedSeasonActive ? (summary ? summary.playingMatch : tournament.playing[0]) : null
  const upNext = isSelectedSeasonActive ? (summary ? summary.upNextMatch : tournament.upNext) : null
  const scheduled = summary ? summary.remainingMatches : tournament.matches.filter(match => match.status === 'scheduled')
  const displayOrder = [...scheduled].sort((a, b) => {
    const priority = (id: string) => id === playing?.id ? 0 : id === upNext?.id ? 1 : 2
    return priority(a.id) - priority(b.id) || a.round_number - b.round_number
      || (a.mixer_sequence_number ?? a.duel_sequence_number ?? 0) - (b.mixer_sequence_number ?? b.duel_sequence_number ?? 0)
      || a.id.localeCompare(b.id)
  })
  const guestMatch = displayOrder[0] ?? tournament.recentResult
  const upcoming = !isSelectedSeasonActive ? [] : player ? displayOrder.slice(0,3) : guestMatch ? [guestMatch] : []
  const names = new Map(players.map(item => [item.id, item.name]))
  const playerDetails = new Map(pool.data?.map(item => [item.id, item]))
  const loading = seasonLoading || fixtures.isLoading
  const firstOpen = upcoming.find(match => matchBettingStatus(match) === 'open')

  function renderMatch(match: MatchWithTeams) {
    return <div key={match.id}><HomeFixtureCard match={match} names={names} players={playerDetails} playerId={player?.id}
      playing={match.id === playing?.id} queued={match.id === upNext?.id} showLogin={match.id === firstOpen?.id} meta={meta} betData={betData} pool={pool} />
      <Link className="flex min-h-11 items-center justify-center rounded-b-xl bg-emerald-950/60 text-sm font-bold text-emerald-200" to={leaguePath(`/matches?scope=${player ? 'mine' : 'all'}&status=all&match=${encodeURIComponent(match.id)}`)}>{t('ux.view')} ›</Link>
    </div>
  }

  return (
    <><section className="min-w-0" aria-labelledby={`${selectId}-title`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1">
          <h2 id={`${selectId}-title`} className="wrap-anywhere text-xl font-extrabold tracking-tight text-white">{player ? t('ux.hello',{name:player.name}) : t('matches.title')}</h2>
          {player && !loading && !fixtures.isError && scheduled.length > 0 ? <p className="mt-0.5 text-xs text-slate-400">{t('home.remaining', { count: scheduled.length })}</p> : null}
        </div>
        <div className="flex min-w-0 max-w-[54%] items-center sm:max-w-[60%]">
          <label htmlFor={selectId} className="sr-only">{t('personal.selectName')}</label>
          <PlayerPicker id={selectId} players={preference.choices} personal={player?.id} value={player?.id ?? ''} disabled={loading || !preference.choices.length}
            onValueChange={value => { setOptions(false); preference.selectPlayer(value) }} />
          {player ? <button type="button" className="grid size-11 shrink-0 place-items-center text-slate-300" aria-label={t('home.options')} aria-expanded={options} onClick={() => setOptions(!options)}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="currentColor"><circle cx="4" cy="10" r="2"/><circle cx="10" cy="10" r="2"/><circle cx="16" cy="10" r="2"/></svg>
          </button> : null}
        </div>
      </div>
      {player && options ? <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 rounded-xl bg-slate-900 px-3 text-sm">
        <label className="inline-flex min-h-11 items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={preference.remember} onChange={event => preference.setRemember(event.target.checked)} className="size-4 accent-emerald-500" />{t('personal.remember')}</label>
        <Link to={leaguePath(`/players/${player.id}`)} className="inline-flex min-h-11 items-center font-semibold text-emerald-300">{t('personal.viewProfile')}</Link>
      </div> : null}
      {!player && !preference.playerId && preference.choices.length > 0 ? <p className="mb-3 text-sm text-emerald-200">{t('home.choose')}</p> : null}
      {preference.playerId && season && fixtures.isSuccess && !player ? <p className="mb-3 text-sm text-slate-400">{t('personal.playerUnavailable')}</p> : null}
      {preference.playerId && preference.remember && !preference.storageAvailable ? <p className="mb-3 text-xs text-amber-300" role="status">{t('personal.storageUnavailable')}</p> : null}
      {loading ? <p role="status" className="rounded-xl border border-slate-700/80 bg-[#0b111e] px-4 py-5 text-sm text-slate-400">{t('common.loading')}</p>
        : fixtures.isError && !fixtures.data ? <div className="rounded-xl border border-rose-500/35 bg-rose-950/30 p-4 text-sm text-rose-200">
          <p role="alert">{t('personal.matchesError')}</p>
          <button type="button" onClick={() => void fixtures.refetch()} className="min-h-11 font-semibold underline">{t('personal.retry')}</button>
        </div>
        : <>
          {player && summary?.hasFixtures && (!isSelectedSeasonActive || !summary.remaining) ?
            <h3 className="rounded-xl bg-emerald-950 p-4 text-lg font-bold text-emerald-100">{t(isSelectedSeasonActive ? 'ux.finished' : 'ux.history')}</h3> : null}
          {!upcoming.length && !summary?.hasFixtures ? <p className="rounded-xl bg-slate-900 p-4 text-sm text-slate-400">{t(player ? 'personal.noFixtures' : 'live.noMatchesTitle')}</p> : null}
          {upcoming[0] && <>
            {player && !playing && <p className="mb-2 text-sm text-emerald-200">{t(upNext ? 'ux.prepare' : 'personal.flexibleOrder')}</p>}
            {renderMatch(upcoming[0])}
          </>}
          {summary && <dl className="my-3 grid grid-cols-3 divide-x divide-slate-800 rounded-xl border border-slate-800 bg-slate-900 py-3 text-center">
            {(['played','wins','remaining'] as const).map(metric => <div key={metric}><dt className="text-xs text-slate-300">{t('ux.'+metric)}</dt><dd className="text-xl font-bold">{summary[metric]}</dd></div>)}
          </dl>}
          {player && upcoming.length === 1 && <Link className="flex min-h-11 items-center justify-end text-sm text-emerald-300" to={leaguePath('/matches?scope=mine&status=all')}>{t('ux.mine')} ›</Link>}
          {player && upcoming.length > 1 && <>
            <div className="flex items-center justify-between"><h3 className="font-bold">{t('ux.upcoming')}</h3>
            <Link className="py-3 text-sm text-emerald-300" to={leaguePath('/matches?scope=mine&status=upcoming')}>{t('ux.more')} ›</Link></div>
            <div className="space-y-2">{upcoming.slice(1).map(renderMatch)}</div>
          </>}
          {player && season && summary?.results.length ? <>
            <Link className="float-right flex min-h-11 items-center text-sm text-emerald-300" to={leaguePath('/matches?scope=mine&status=results')} aria-label={t('ux.results')}>{t('ux.more')} ›</Link>
            <PersonalTournamentDetails key={`${season.id}:${player.id}`} player={player} season={season} matches={matchList} />
            <div className="space-y-2">{summary.results.filter(m => m.status === 'completed' || m.status === 'forfeit').slice(0,3).map(renderMatch)}</div>
          </> : null}
          {!player || !summary?.hasFixtures ? <Link to={leaguePath('/matches?scope=all')} className="inline-flex min-h-11 items-center text-sm font-semibold text-emerald-300">{t('home.allMatches')} ›</Link> : null}
        </>}
    </section>{overview?.(player?.id)}</>
  )
}
