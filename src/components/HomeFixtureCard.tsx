import { useId, useState, type ReactNode } from 'react'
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
import { Button, ButtonLink, StatusBadge, type StatusTone } from './ui'

export function HomeFixtureCard({
  match,
  names,
  players,
  playerId,
  viewerId = playerId,
  playing = false,
  queued = false,
  featured = false,
  showLogin,
  meta,
  betData,
  pool,
  footerAction,
}: {
  match: MatchWithTeams
  names: ReadonlyMap<string, string>
  players: ReadonlyMap<string, PoolPlayer>
  playerId?: string
  viewerId?: string | null
  playing?: boolean
  queued?: boolean
  featured?: boolean
  showLogin: boolean
  meta: ReturnType<typeof useMatchPlayerMeta>
  betData: ReturnType<typeof useBetData>
  pool: ReturnType<typeof usePlayerPool>
  footerAction?: ReactNode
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
    return <ul className="space-y-2.5">{ordered.map(id => {
      const name = names.get(id) ?? team.players?.find(p => p.pool_player_id === id)?.name ?? t('personal.unknownPlayer')
      const selected = id === playerId
      const rank = meta.rankingsById.get(id)
      const progress = usesRanked(league.id) && rank?.rank != null && hasRank(rank.ranked) ? rank.ranked : undefined
      return <li key={id} className={`flex min-w-0 items-center gap-2.5 ${right ? 'flex-row-reverse text-right' : ''}`}>
        <span className="relative shrink-0">
          <PlayerAvatar name={name} avatarUrl={players.get(id)?.avatar_url} size="sm" className={selected ? 'ring-2 ring-[#34D399]' : ''} />
          {progress ? <RankCrest score={progress.rp} className="absolute -bottom-2.5 left-1/2 size-6 -translate-x-1/2 drop-shadow-md" /> : null}
        </span>
        <span className={`min-w-0 wrap-anywhere text-sm leading-snug font-bold drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ${selected ? 'text-[#34D399]' : 'text-[#F8FAFC]'}`}>
          {name}{id === viewerId ? <span className="sr-only"> · {t('personal.you')}</span> : null}
        </span>
      </li>
    })}</ul>
  }

  const result = scored && personal && match.winner_team_id ? sides[0].team.id === match.winner_team_id ? 'personal.win' : 'personal.loss' : status
  const upcoming = match.status === 'scheduled'
  const highlight = upcoming && (playing || queued || match.live_status === 'playing')
  const badgeTone: StatusTone = playing || result === 'personal.loss' || match.status === 'forfeit'
    ? 'danger'
    : queued
      ? 'warning'
      : result === 'personal.win' || match.status === 'completed'
        ? 'success'
        : match.status === 'cancelled'
          ? 'neutral'
          : 'info'

  const borderClass = playing
    ? 'border-[#F87171]/80 shadow-[0_14px_34px_-12px_rgba(248,113,113,0.3)]'
    : queued
      ? 'border-amber-400/75 shadow-[0_14px_34px_-12px_rgba(251,191,36,0.22)]'
      : featured
        ? 'border-[#34D399]/70 shadow-[0_14px_36px_-12px_rgba(52,211,153,0.24)]'
        : 'border-[#2B3D58] shadow-[0_10px_28px_-12px_rgba(2,6,23,0.7)]'

  return (
    <article
      data-home-detail={match.id}
      className={`min-w-0 overflow-hidden rounded-2xl border bg-[#111C2E] ${borderClass}`}
    >
      <div className={`flex min-h-11 flex-wrap items-center justify-between gap-2 border-b border-[#2B3D58] px-4 py-2.5 ${playing ? 'bg-rose-950/55' : queued ? 'bg-amber-950/45' : 'bg-[#19283D]/85'}`}>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <StatusBadge tone={badgeTone} pulse={playing}>
            {t(result)}
          </StatusBadge>
          <span className="text-xs font-semibold text-[#B6C2D4] sm:text-sm">
            {playing && match.live_court_number ? t('live.court', { number: match.live_court_number }) : label}
          </span>
        </div>
        {offersAvailable && !authLoading && (user || showLogin) && (
          !user ? (
            <ButtonLink to={leaguePath('/login')} variant="tertiary" size="md" showArrow className="min-h-11 px-2 text-xs">
              {t('home.loginTrustMeBro')}
            </ButtonLink>
          ) : (
            <Button
              variant="secondary"
              size="md"
              aria-expanded={view !== null}
              aria-controls={view ? panelId : undefined}
              onClick={() => { setCreated(false); setView(view ? null : offers.length > 0 ? 'offers' : 'offer') }}
              className="px-3 text-xs"
            >
              {offers.length ? t('matchBets.offers', { count: offers.length }) : t('bets.title')} {view ? '−' : '+'}
            </Button>
          )
        )}
      </div>

      <div className="relative isolate grid grid-cols-2 overflow-hidden">
        {sides.map((side, index) => {
          const right = index === 1
          const won = scored && match.winner_team_id === side.team.id
          const honor = resolveSideHonor(side.ids, meta.honors)
          return (
            <div
              key={side.team.id}
              data-home-match-side={right ? 'right' : 'left'}
              className={`relative isolate flex min-w-0 flex-col justify-center gap-2 overflow-hidden ${featured ? 'py-5' : 'py-4'} ${
                right
                  ? 'bg-linear-to-l from-[#102741] via-[#111C2E] to-[#111C2E] pr-3.5 pl-6 text-right'
                  : 'bg-linear-to-r from-[#0F2C2B] via-[#111C2E] to-[#111C2E] pr-6 pl-3.5'
              } ${highlight || featured ? 'min-h-32' : 'min-h-24'}`}
            >
              <HomeSideEffects honor={honor} right={right} highlight={highlight} status={match.status} />
              {personal && playerId === viewerId ? <span className="sr-only">{t(right ? 'personal.opponents' : 'personal.yourPair')}</span> : null}
              {!mixer ? <p className="wrap-anywhere text-xs font-bold tracking-wide text-[#B6C2D4] uppercase">{side.team.name}</p> : null}
              {lineup(side, right)}
              {scored ? (
                <p
                  aria-label={t('matches.teamScore', { name: side.team.name, score: side.score })}
                  className={`ds-score mt-1 ${won ? 'text-[#34D399]' : 'text-[#F8FAFC]'}`}
                >
                  {side.score}
                </p>
              ) : null}
            </div>
          )
        })}
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-linear-to-b from-transparent via-[#64748B]/70 to-transparent" />
        <span
          aria-hidden="true"
          className="font-serif-crest pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-lg border border-[#64748B] bg-[#080D16] px-2 py-1 text-xs font-black tracking-wider text-[#F8FAFC] uppercase shadow-lg"
        >
          {scored ? '–' : t('common.vs')}
        </span>
      </div>

      {created ? <p role="status" className="border-t border-[#2B3D58] bg-[#0D2726] px-4 py-2.5 text-sm font-semibold text-[#34D399]">{t('bets.created')}</p> : null}

      {offersAvailable && view && user ? (
        <div id={panelId} className="border-t border-[#2B3D58] bg-[#0B1422] p-4">
          {loading ? <p role="status" className="p-2 text-sm text-[#B6C2D4]">{t('common.loading')}</p>
            : error ? <p role="alert" className="p-2 text-sm text-[#F87171]">{betErrorMessage(error, t)}</p>
            : !accountId ? <p className="p-2 text-sm text-amber-200">{t('bets.unlinked')}</p>
            : !activeMember ? <p className="p-2 text-sm text-amber-200">{t('bets.inactive')}</p>
            : <MatchBetPanel key={`${user.id}:${accountId}`} match={match} playerId={accountId} wallet={wallet.data} pool={pool.data ?? []} offers={offers}
              eligible={eligible} view={view} onViewChange={setView} onCreated={() => { setView(null); setCreated(true) }} />}
        </div>
      ) : null}

      {footerAction ? (
        <div className="border-t border-[#2B3D58] bg-[#0E1828] p-3 sm:px-4">
          {footerAction}
        </div>
      ) : null}
    </article>
  )
}

export function HomeSideEffects({ honor, right, highlight, status }: {
  honor: ReturnType<typeof resolveSideHonor>
  right: boolean
  highlight: boolean
  status: MatchWithTeams['status']
}) {
  const portrait = honor.portraits[0]
  const upcoming = status === 'scheduled'
  return (
    <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
      {highlight ? <HonorAnimation portrait={portrait} fire={honor.fireStage || null} variant={right ? 'away' : 'home'} />
        : <>
          {portrait && <img src={portraitArt[portrait.kind]} alt="" loading="lazy" className="size-full object-cover object-[center_20%]" />}
          {honor.fireStage > 0 && (upcoming
            ? <div data-fire-mode="subtle" className="absolute inset-0 opacity-45">
                <HonorAnimation fire={honor.fireStage || null} overPortrait={Boolean(portrait)} variant={right ? 'away' : 'home'} />
              </div>
            : status === 'completed' && <div data-fire-mode="glow" className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_100%,#fb923ccc,transparent_78%)]" />)}
        </>}
      <div className="absolute inset-0 bg-linear-to-t from-[#080D16]/75 via-[#080D16]/30 to-transparent" />
    </div>
  )
}
