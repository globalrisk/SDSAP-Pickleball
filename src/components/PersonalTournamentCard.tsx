import { useId, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { useSeason } from '../context/SeasonContext'
import { useMatches } from '../hooks/useMatches'
import { usePlayerPool } from '../hooks/usePlayerPool'
import { usePlayerPreference } from '../hooks/usePlayerPreference'
import { buildPersonalTournament } from '../lib/personalTournament'
import { seasonMatchPlayers } from '../lib/playerMatches'
import { buildTournamentView } from '../lib/tournamentMode'
import { HomeFixtureCard } from './HomeFixtureCard'
import { PersonalTournamentDetails } from './PersonalTournamentDetails'
import { Select } from './Select'

export function PersonalTournamentCard() {
  const { t, i18n } = useTranslation()
  const { leaguePath } = useLeague()
  const { selectedSeason: season, isLoading: seasonLoading, isSelectedSeasonActive } = useSeason()
  const preference = usePlayerPreference()
  const pool = usePlayerPool()
  const fixtures = useMatches()
  const selectId = useId()
  const [openSchedule, setOpenSchedule] = useState<string | null>(null)
  const players = useMemo(
    () => seasonMatchPlayers(fixtures.data ?? [], season?.id, pool.data ?? [], i18n.language),
    [fixtures.data, season?.id, pool.data, i18n.language],
  )
  const player = players.find((item) => item.id === preference.playerId)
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
  const featured = displayOrder[0] ?? (summary ? summary.results[0] : tournament.recentResult)
  const scheduleScope = `${season?.id}:${player?.id}`
  const expanded = Boolean(player && openSchedule === scheduleScope && displayOrder.length > 1)
  const names = new Map(players.map(item => [item.id, item.name]))
  const playerDetails = new Map(pool.data?.map(item => [item.id, item]))
  const loading = seasonLoading || fixtures.isLoading
  const browseMatches = <Link to={leaguePath('/matches')} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-emerald-300 hover:underline">{t('home.allMatches')} <span aria-hidden="true">›</span></Link>

  return (
    <section className="min-w-0" aria-labelledby={`${selectId}-title`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1">
          <h2 id={`${selectId}-title`} className="text-xl font-extrabold tracking-tight text-white">{t(player ? 'home.myMatches' : 'matches.title')}</h2>
          {player && !loading && !fixtures.isError && scheduled.length > 0 ? <p className="mt-0.5 text-xs text-slate-400">{t('home.remaining', { count: scheduled.length })}</p> : null}
        </div>
        <div className="min-w-0 max-w-[54%] sm:max-w-[60%]">
          <label htmlFor={selectId} className="sr-only">{t('personal.selectName')}</label>
          <Select id={selectId} value={player?.id ?? ''} disabled={loading || fixtures.isError || players.length === 0}
            onValueChange={value => { setOpenSchedule(null); preference.selectPlayer(value || null) }} className="max-w-52">
            <option value="">{t('personal.chooseName')}</option>
            {players.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </Select>
        </div>
      </div>
      {preference.playerId && season && fixtures.isSuccess && !player ? <p className="mb-3 text-sm text-slate-400">{t('personal.playerUnavailable')}</p> : null}
      {preference.playerId && preference.remember && !preference.storageAvailable ? <p className="mb-3 text-xs text-amber-300" role="status">{t('personal.storageUnavailable')}</p> : null}
      {loading ? <p role="status" className="rounded-xl border border-slate-700/80 bg-[#0b111e] px-4 py-5 text-sm text-slate-400">{t('common.loading')}</p>
        : fixtures.isError ? <div className="rounded-xl border border-rose-500/35 bg-rose-950/30 p-4 text-sm text-rose-200">
          <p role="alert">{t('personal.matchesError')}</p>
          <button type="button" onClick={() => void fixtures.refetch()} className="min-h-11 font-semibold underline">{t('personal.retry')}</button>
        </div>
        : featured ? <HomeFixtureCard key={featured.id} match={featured} names={names} players={playerDetails} playerId={player?.id} playing={featured.id === playing?.id} queued={featured.id === upNext?.id} actions={browseMatches} />
        : <div className="rounded-xl border border-slate-700/80 bg-[#0b111e] p-4 text-sm text-slate-400">
          <p>{t(player ? 'personal.noFixtures' : 'live.noMatchesTitle')}</p>
          {browseMatches}
        </div>}
      {player && displayOrder.length > 1 && !loading && !fixtures.isError ? <div className="mt-2">
        <button type="button" aria-expanded={expanded} aria-controls={`${selectId}-schedule`} onClick={() => setOpenSchedule(expanded ? null : scheduleScope)}
          className="min-h-11 w-full rounded-xl border border-slate-700/80 bg-[#0b111e] px-3 text-left text-sm font-semibold text-emerald-300 hover:border-emerald-400/35">
          {t(expanded ? 'home.hideMyMatches' : 'home.showMyMatches')}
        </button>
        <div id={`${selectId}-schedule`} hidden={!expanded} className="space-y-2 pt-2">
          {expanded ? <>
            {displayOrder.some(match => match.id !== playing?.id && match.id !== upNext?.id) ? <p className="pb-1 text-xs text-slate-400">{t('personal.flexibleOrder')}</p> : null}
            {displayOrder.slice(1).map(match => <HomeFixtureCard key={match.id} match={match} names={names} players={playerDetails} playerId={player.id} playing={match.id === playing?.id} queued={match.id === upNext?.id} />)}
          </> : null}
        </div>
      </div> : null}
      {player && season && summary && !loading && !fixtures.isError ? <PersonalTournamentDetails key={`${season.id}:${player.id}`} player={player} season={season} matches={matchList} names={names} preference={preference} /> : null}
    </section>
  )
}
