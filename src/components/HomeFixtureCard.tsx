import { useId, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { useLeague } from '../context/LeagueContext'
import { useSeason } from '../context/SeasonContext'
import { useBetData } from '../hooks/useBets'
import { usePlayerPool } from '../hooks/usePlayerPool'
import { betErrorMessage } from '../lib/betsApi'
import { duelFixtureGameLabel } from '../lib/duelFixtureGames'
import { matchBettingStatus } from '../lib/matchBetting'
import { resolveMatchLineups } from '../lib/playerMatches'
import type { MatchWithTeams } from '../types'
import { MatchBetPanel } from './MatchBetPanel'

const actionClass = 'inline-flex min-h-11 items-center rounded-lg border border-slate-700 bg-slate-900/75 px-3 text-sm font-semibold text-slate-100 hover:border-emerald-400/40 hover:text-emerald-200'

export function HomeFixtureCard({ match, names, playing = false, queued = false, showLineups = false, actions }: {
  match: MatchWithTeams
  names: ReadonlyMap<string, string>
  playing?: boolean
  queued?: boolean
  showLineups?: boolean
  actions?: ReactNode
}) {
  const { t } = useTranslation()
  const { league } = useLeague()
  const { selectedSeason, isSelectedSeasonActive } = useSeason()
  const { homeIds, awayIds } = resolveMatchLineups(match)
  const label = duelFixtureGameLabel(t, match, selectedSeason?.duel_draft_plan?.settings.gamesPerFixture)
    ?? t('personal.round', { number: match.round_number })
  const status = playing ? 'personal.playing' : queued ? 'personal.upNext' : match.status === 'scheduled' ? 'home.scheduled' : `status.${match.status}`
  const sides = [
    { team: match.home_team, ids: homeIds, score: match.home_score },
    { team: match.away_team, ids: awayIds, score: match.away_score },
  ]
  const playerNames = sides.map(({ team, ids }) => ids.map(id => names.get(id)
    ?? team.players?.find(player => player.pool_player_id === id)?.name ?? t('personal.unknownPlayer')))
  const offersAvailable = Boolean(actions) && league.status === 'active' && isSelectedSeasonActive && matchBettingStatus(match) === 'open'
  const score = match.status === 'completed' && match.home_score != null && match.away_score != null

  function lineup(index: number) {
    return <ul className="space-y-0.5 text-xs text-slate-300">{playerNames[index].map((name, playerIndex) => <li key={sides[index].ids[playerIndex]} className="wrap-anywhere">{name}</li>)}</ul>
  }

  return <article data-home-match={match.id} className={`min-w-0 rounded-2xl border bg-[#0d1524] ${playing || queued ? 'border-emerald-400/35' : 'border-slate-700/80'}`}>
    <div className="px-4 py-3">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <span className="font-bold uppercase tracking-wide text-emerald-300">{t(status)}</span>
        <span className="text-slate-400">{playing && match.live_court_number ? t('live.court', { number: match.live_court_number }) : label}</span>
      </p>
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2">
        {sides.map(({ team }, index) => <div key={team.id} className={`min-w-0 space-y-1 ${index ? 'col-start-3 row-start-1 text-right' : 'col-start-1 row-start-1'}`}>
          {match.mixer_sequence_number == null
            ? <p className={`flex items-center gap-1.5 text-sm font-bold text-white ${index ? 'justify-end' : ''}`}><span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: team.color || '#64748b' }} /><span className="min-w-0 wrap-anywhere">{team.name}</span></p>
            : lineup(index)}
          {showLineups && match.mixer_sequence_number == null ? lineup(index) : null}
        </div>)}
        <span className="col-start-2 row-start-1 self-center whitespace-nowrap text-xs font-bold text-slate-400">{score ? `${match.home_score}–${match.away_score}` : t('common.vs')}</span>
      </div>
      {!showLineups && match.mixer_sequence_number == null ? <details className="mt-1">
        <summary className="min-h-11 cursor-pointer content-center text-xs font-semibold text-slate-300">{t('personal.matchDetails')}</summary>
        <div className="grid grid-cols-2 gap-3 pb-2">{lineup(0)}<div className="text-right">{lineup(1)}</div></div>
      </details> : null}
    </div>
    {offersAvailable ? <HomeMatchOffers match={match}>{actions}</HomeMatchOffers>
      : actions ? <div className="flex items-center border-t border-slate-800 px-4">{actions}</div> : null}
  </article>
}

function HomeMatchOffers({ match, children }: { match: MatchWithTeams; children: ReactNode }) {
  const { t } = useTranslation()
  const { user, isLoading: authLoading } = useAuth()
  const { leaguePath } = useLeague()
  const { account, wallet, bets } = useBetData({ includeHistory: false })
  const pool = usePlayerPool()
  const panelId = useId()
  const offers = (bets.data ?? []).filter(bet => bet.state === 'open' && bet.matchId === match.id && bet.seasonId === match.season_id)
  const playerId = account.data?.playerId
  const activeMember = pool.data?.some(player => player.id === playerId && player.status === 'active')
  const [view, setView] = useState<'offer' | 'offers' | null>(null)
  const [created, setCreated] = useState(false)
  const loading = account.isLoading || (!!playerId && (wallet.isLoading || bets.isLoading || pool.isLoading))
  const error = account.error ?? wallet.error ?? bets.error ?? pool.error
  const eligible = Boolean(user && playerId && activeMember && wallet.data && !error)

  return <>
    <div className="flex flex-wrap items-center justify-between gap-x-2 border-t border-slate-800 px-4 py-1">
      {children}
      {!authLoading && !user ? <Link to={leaguePath('/login')} className={actionClass}>{t('bets.title')}</Link>
        : user ? <button type="button" aria-expanded={view !== null} aria-controls={view ? panelId : undefined}
          onClick={() => { setCreated(false); setView(view ? null : offers.length > 0 ? 'offers' : 'offer') }}
          className={actionClass}>{offers.length > 0 ? t('matchBets.offers', { count: offers.length }) : t('bets.title')}</button> : null}
    </div>
    {created ? <p role="status" className="px-4 pb-3 text-sm text-emerald-300">{t('bets.created')}</p> : null}
    {view && user ? <div id={panelId} className="px-3 pb-3">
      {loading ? <p role="status" className="p-2 text-sm text-slate-400">{t('common.loading')}</p>
        : error ? <p role="alert" className="p-2 text-sm text-rose-300">{betErrorMessage(error, t)}</p>
        : !playerId ? <p className="p-2 text-sm text-amber-200">{t('bets.unlinked')}</p>
        : !activeMember ? <p className="p-2 text-sm text-amber-200">{t('bets.inactive')}</p>
        : <MatchBetPanel key={`${user.id}:${playerId}`} match={match} playerId={playerId} wallet={wallet.data} pool={pool.data ?? []} offers={offers}
          eligible={eligible} view={view} onViewChange={setView} onCreated={() => { setView(null); setCreated(true) }} />}
    </div> : null}
  </>
}
