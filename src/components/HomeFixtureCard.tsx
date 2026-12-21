import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { useLeague } from '../context/LeagueContext'
import { useSeason } from '../context/SeasonContext'
import type { useBetData } from '../hooks/useBets'
import type { usePlayerPool } from '../hooks/usePlayerPool'
import { resolveSideHonor, type useMatchPlayerMeta } from '../hooks/useMatchPlayerMeta'
import { portraitArt } from '../lib/honorBackdropRenderer'
import { hasRank, usesRanked } from '../lib/ranked'
import { RankCrest } from './RankCrest'
import { HonorAnimation } from './HonorAnimation'
import { betErrorMessage } from '../lib/betsApi'
import { duelFixtureGameLabel } from '../lib/duelFixtureGames'
import { matchBettingStatus } from '../lib/matchBetting'
import { resolveMatchLineups } from '../lib/playerMatches'
import type { MatchWithTeams, PoolPlayer } from '../types'
import { MatchBetPanel } from './MatchBetPanel'
import { PlayerAvatar } from './PlayerAvatar'

const actionClass = 'inline-flex min-h-11 min-w-11 items-center justify-center px-2.5 text-xs font-bold text-amber-200 hover:underline'

export function HomeFixtureCard({ match, names, players, playerId, playing = false, queued = false, showLogin, meta, betData, pool }: {
  match: MatchWithTeams
  names: ReadonlyMap<string, string>
  players: ReadonlyMap<string, PoolPlayer>
  playerId?: string
  playing?: boolean
  queued?: boolean
  showLogin: boolean
  meta: ReturnType<typeof useMatchPlayerMeta>
  betData: ReturnType<typeof useBetData>
  pool: ReturnType<typeof usePlayerPool>
}) {
  const { t } = useTranslation()
  const { league, leaguePath } = useLeague()
  const { selectedSeason, isSelectedSeasonActive } = useSeason()
  const { homeIds, awayIds } = resolveMatchLineups(match)
  const label = match.mixer_sequence_number === match.round_number
    ? t('rotation.matchNumber', { number: match.mixer_sequence_number })
    : duelFixtureGameLabel(t, match, selectedSeason?.duel_draft_plan?.settings.gamesPerFixture)
      ?? t('personal.round', { number: match.round_number })
  const status = playing ? 'personal.playing' : queued ? 'personal.upNext' : match.status === 'scheduled' ? 'home.scheduled' : `status.${match.status}`
  const home = { team: match.home_team, ids: homeIds, score: match.home_score }
  const away = { team: match.away_team, ids: awayIds, score: match.away_score }
  const playerOnAway = playerId != null && !homeIds.includes(playerId) && awayIds.includes(playerId)
  const sides = playerOnAway ? [away, home] : [home, away]
  const personal = playerId != null && sides[0].ids.includes(playerId)
  const mixer = match.mixer_sequence_number != null
  const offersAvailable = league.status === 'active' && isSelectedSeasonActive && matchBettingStatus(match) === 'open'
  const scored = match.status === 'completed' && match.home_score != null && match.away_score != null

  const { user, isLoading: authLoading } = useAuth()
  const { account, wallet, bets } = betData
  const panelId = useId()
  const offers = (bets.data ?? []).filter(bet => bet.state === 'open' && bet.matchId === match.id && bet.seasonId === match.season_id)
  const accountId = account.data?.playerId
  const activeMember = accountId && players.get(accountId)?.status === 'active'
  const [view, setView] = useState<'offer' | 'offers' | null>(null)
  const [created, setCreated] = useState(false)
  const loading = account.isLoading || (!!accountId && (wallet.isLoading || bets.isLoading || pool.isLoading))
  const error = account.error ?? wallet.error ?? bets.error ?? pool.error
  const eligible = Boolean(user && accountId && activeMember && wallet.data && !error)

  function lineup({ team, ids }: typeof home, right: boolean) {
    const ordered = playerId && ids.includes(playerId) ? [playerId, ...ids.filter(id => id !== playerId)] : ids
    return <ul className="space-y-2">{ordered.map(id => {
      const name = names.get(id) ?? team.players?.find(p => p.pool_player_id === id)?.name ?? t('personal.unknownPlayer')
      const selected = id === playerId
      const rank = meta.rankingsById.get(id)
      const progress = usesRanked(league.id) && rank?.rank != null && hasRank(rank.ranked) ? rank.ranked : undefined
      return <li key={id} className={`flex min-w-0 items-center gap-2 ${right ? 'flex-row-reverse text-right' : ''}`}>
        <span className="relative shrink-0">
          <PlayerAvatar name={name} avatarUrl={players.get(id)?.avatar_url} size="sm" className={selected ? 'ring-2 ring-emerald-300' : ''} />
          {progress ? <RankCrest score={progress.rp} className="absolute -bottom-2.5 left-1/2 size-6 -translate-x-1/2 drop-shadow-md" /> : null}
        </span>
        <span className={`min-w-0 wrap-anywhere text-[13px] leading-tight font-bold drop-shadow-[0_1px_2px_black] sm:text-sm ${selected ? 'text-emerald-200' : 'text-white'}`}>
          {name}{selected ? <span className="sr-only"> · {t('personal.you')}</span> : null}
        </span>
      </li>
    })}</ul>
  }

  const result = scored && personal && match.winner_team_id ? sides[0].team.id === match.winner_team_id ? 'personal.win' : 'personal.loss' : status
  const upcoming = match.status === 'scheduled'
  const highlight = upcoming && (playing || queued || match.live_status === 'playing')
  return <article data-home-match={match.id} className={`min-w-0 overflow-hidden rounded-xl border bg-[#0b1120] ${playing ? 'border-rose-400/80' : queued ? 'border-amber-300/80' : 'border-slate-700/80'}`}>
    <div className={`flex min-h-8 flex-wrap items-center justify-between gap-x-1 pl-3 text-xs font-bold ${playing ? 'bg-rose-950/70' : queued ? 'bg-amber-950/60' : ''}`}>
      <div className="flex flex-wrap items-center gap-x-2 py-1 pr-1">
        <span className={playing || result === 'personal.loss' ? 'text-rose-300' : queued ? 'text-amber-200' : 'text-emerald-300'}>{t(result)}</span>
        <span className="font-medium text-slate-300">{playing && match.live_court_number ? t('live.court', { number: match.live_court_number }) : label}</span>
      </div>
      {offersAvailable && !authLoading && (user || showLogin) && (!user ? <Link to={leaguePath('/login')} className={actionClass}>{t('home.loginTrustMeBro')} ›</Link>
        : <button type="button" aria-expanded={view !== null} aria-controls={view ? panelId : undefined}
          onClick={() => { setCreated(false); setView(view ? null : offers.length > 0 ? 'offers' : 'offer') }}
          className={actionClass}>{offers.length ? t('matchBets.offers', { count: offers.length }) : t('bets.title')} {view ? '−' : '+'}</button>)}
    </div>
    <div className="relative isolate grid grid-cols-2 overflow-hidden">
      {sides.map((side, index) => {
        const right = index === 1
        const won = scored && match.winner_team_id === side.team.id
        const honor = resolveSideHonor(side.ids, meta.honors)
        const portrait = honor.portraits[0]
        return <div key={side.team.id} data-home-match-side={right ? 'right' : 'left'}
          className={`relative isolate flex min-w-0 flex-col justify-center gap-1.5 overflow-hidden border-t py-3 ${right ? 'border-sky-400/40 bg-linear-to-l from-sky-950 to-slate-950 pr-2.5 pl-5 text-right' : 'border-emerald-400/40 bg-linear-to-r from-emerald-950 to-slate-950 pr-5 pl-2.5'} ${highlight ? 'min-h-28' : ''}`}>
          <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
            {highlight ? <HonorAnimation portrait={portrait} fire={honor.fireStage || null} variant={right ? 'away' : 'home'} />
              : <>
                {portrait && <img src={portraitArt[portrait.kind]} alt="" loading="lazy" className="size-full object-cover object-[center_20%]" />}
                {honor.fireStage > 0 && (upcoming
                  ? <div data-fire-mode="subtle" className="absolute inset-0 opacity-45">
                      <HonorAnimation fire={honor.fireStage || null} overPortrait={Boolean(portrait)} variant={right ? 'away' : 'home'} />
                    </div>
                  : match.status === 'completed' && <div data-fire-mode="glow" className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_100%,#fb923ccc,transparent_78%)]" />)}
              </>}
            <div className="absolute inset-0 bg-linear-to-t from-slate-950/75 via-slate-950/35 to-transparent" />
          </div>
          {personal ? <span className="sr-only">{t(right ? 'personal.opponents' : 'personal.yourPair')}</span> : null}
          {!mixer ? <p className="wrap-anywhere text-xs font-extrabold text-white">{side.team.name}</p> : null}
          {lineup(side, right)}
          {scored ? <p aria-label={t('matches.teamScore', { name: side.team.name, score: side.score })} className={`mt-1 text-xl leading-none font-black tabular-nums ${won ? 'text-emerald-300' : 'text-slate-200'}`}>{side.score}</p> : null}
        </div>
      })}
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/2 w-px -skew-x-12 bg-linear-to-b from-transparent via-amber-100 to-transparent" />
      <span aria-hidden="true" className="font-serif-crest pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -skew-x-12 rounded-sm border border-amber-300/50 bg-slate-950 px-1.5 py-1 text-xs font-black uppercase italic text-amber-200 shadow-lg">{scored ? '–' : t('common.vs')}</span>
    </div>
    {created ? <p role="status" className="px-4 pb-3 text-sm text-emerald-300">{t('bets.created')}</p> : null}
    {offersAvailable && view && user ? <div id={panelId} className="px-3 pb-3">
      {loading ? <p role="status" className="p-2 text-sm text-slate-400">{t('common.loading')}</p>
        : error ? <p role="alert" className="p-2 text-sm text-rose-300">{betErrorMessage(error, t)}</p>
        : !accountId ? <p className="p-2 text-sm text-amber-200">{t('bets.unlinked')}</p>
        : !activeMember ? <p className="p-2 text-sm text-amber-200">{t('bets.inactive')}</p>
        : <MatchBetPanel key={`${user.id}:${accountId}`} match={match} playerId={accountId} wallet={wallet.data} pool={pool.data ?? []} offers={offers}
          eligible={eligible} view={view} onViewChange={setView} onCreated={() => { setView(null); setCreated(true) }} />}
    </div> : null}
  </article>
}
