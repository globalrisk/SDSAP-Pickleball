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
import type { MatchWithTeams, PoolPlayer } from '../types'
import { MatchBetPanel } from './MatchBetPanel'
import { PlayerAvatar } from './PlayerAvatar'

const actionClass = 'inline-flex min-h-11 items-center rounded-lg border border-slate-700 bg-slate-900/75 px-3 text-sm font-semibold text-slate-100 hover:border-emerald-400/40 hover:text-emerald-200'

export function HomeFixtureCard({ match, names, players, playerId, playing = false, queued = false, actions }: {
  match: MatchWithTeams
  names: ReadonlyMap<string, string>
  players: ReadonlyMap<string, PoolPlayer>
  playerId?: string
  playing?: boolean
  queued?: boolean
  actions?: ReactNode
}) {
  const { t } = useTranslation()
  const { league } = useLeague()
  const { selectedSeason, isSelectedSeasonActive } = useSeason()
  const { homeIds, awayIds } = resolveMatchLineups(match)
  const label = duelFixtureGameLabel(t, match, selectedSeason?.duel_draft_plan?.settings.gamesPerFixture)
    ?? t('personal.round', { number: match.round_number })
  const status = playing ? 'personal.playing' : queued ? 'personal.upNext' : match.status === 'scheduled' ? 'home.scheduled' : `status.${match.status}`
  const home = { team: match.home_team, ids: homeIds, score: match.home_score }
  const away = { team: match.away_team, ids: awayIds, score: match.away_score }
  const playerOnAway = playerId != null && !homeIds.includes(playerId) && awayIds.includes(playerId)
  const sides = playerOnAway ? [away, home] : [home, away]
  const personal = playerId != null && sides[0].ids.includes(playerId)
  const mixer = match.mixer_sequence_number != null
  const offersAvailable = Boolean(actions) && league.status === 'active' && isSelectedSeasonActive && matchBettingStatus(match) === 'open'
  const scored = match.status === 'completed' && match.home_score != null && match.away_score != null

  function lineup({ team, ids }: typeof home) {
    const ordered = playerId != null && ids.includes(playerId) ? [playerId, ...ids.filter(id => id !== playerId)] : ids
    return <ul className="space-y-1.5">{ordered.map(id => {
      const name = names.get(id) ?? team.players?.find(player => player.pool_player_id === id)?.name ?? t('personal.unknownPlayer')
      const selected = id === playerId
      return <li key={id} className="flex min-w-0 items-center gap-1.5">
        <PlayerAvatar name={name} avatarUrl={players.get(id)?.avatar_url} size="xs" className={selected ? 'ring-emerald-400/55' : ''} />
        <span className={`min-w-0 wrap-anywhere text-xs leading-snug ${selected ? 'font-bold text-emerald-200' : 'font-medium text-slate-100'}`}>
          {name}{selected ? <span className="sr-only"> · {t('personal.you')}</span> : null}
        </span>
      </li>
    })}</ul>
  }

  return <article data-home-match={match.id} className={`min-w-0 rounded-2xl border bg-[#0d1524] ${playing || queued ? 'border-emerald-400/40' : 'border-slate-700/80'}`}>
    <div className="px-3 py-3 sm:px-4">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <span className={`rounded-md border px-2 py-1 text-[10px] leading-tight font-bold uppercase tracking-wider ${playing ? 'border-rose-400/40 bg-rose-950/70 text-rose-200' : queued ? 'border-emerald-400/40 bg-emerald-950/70 text-emerald-200' : 'border-slate-700/90 bg-slate-900/90 text-slate-300'}`}>{t(status)}</span>
        <span className="text-slate-400">{playing && match.live_court_number ? t('live.court', { number: match.live_court_number }) : label}</span>
      </p>
      <div className="relative mt-2 grid grid-cols-2 gap-5 rounded-xl sm:gap-7">
        {sides.map((side, index) => {
          const ownPair = personal && index === 0
          const won = scored && match.winner_team_id === side.team.id
          const accent = ownPair ? '#34d399' : side.team.color || '#64748b'
          return <div key={side.team.id} data-home-match-side={index === 0 ? 'left' : 'right'} className={`min-w-0 space-y-2 rounded-xl border border-t-2 px-2.5 py-2.5 sm:px-3 ${ownPair ? 'border-emerald-400/25 bg-linear-to-br from-emerald-950/70 to-[#0b1420]' : 'border-slate-700/75 bg-linear-to-br from-slate-800/75 to-[#0b1420]'}`} style={{ borderTopColor: accent }}>
            {personal ? <p className={`text-[10px] font-bold uppercase tracking-wide ${ownPair ? 'text-emerald-300' : 'text-slate-400'}`}>{t(ownPair ? 'personal.yourPair' : 'personal.opponents')}</p> : null}
            {!mixer ? <p className="flex items-center gap-1.5 text-xs font-bold text-white sm:text-sm"><span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: side.team.color || accent }} /> <span className="min-w-0 wrap-anywhere">{side.team.name}</span></p> : null}
            {personal || mixer ? lineup(side) : null}
            {scored ? <p aria-label={t('matches.teamScore', { name: side.team.name, score: side.score })} className={`text-xl leading-none font-black tabular-nums ${won ? 'text-emerald-300' : 'text-slate-200'}`}>{side.score}</p> : null}
          </div>
        })}
        <span aria-hidden="true" className="font-serif-crest pointer-events-none absolute top-1/2 left-1/2 grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-slate-600 bg-[#090e1b] text-[9px] font-black uppercase tracking-wide text-slate-300 shadow-md">{scored ? '–' : t('common.vs')}</span>
      </div>
      {!personal && !mixer ? <details className="mt-1">
        <summary className="min-h-11 cursor-pointer content-center text-xs font-semibold text-slate-300">{t('personal.matchDetails')}</summary>
        <div className="grid grid-cols-2 gap-5 pb-2">{sides.map(side => <div key={side.team.id} className="min-w-0">{lineup(side)}</div>)}</div>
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
