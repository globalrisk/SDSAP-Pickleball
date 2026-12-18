import { useId } from 'react'
import { usesRanked } from '../lib/ranked'
import { useTournamentRealtime } from '../hooks/useTournamentRealtime'
import { useSeason } from '../context/SeasonContext'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ErrorState, PageHeader, SetupBanner } from '../components/Layout'
import { PlayerProfileHero } from '../components/PlayerProfileHero'
import { ProfileFunStats } from '../components/ProfileFunStats'
import { ProfileRivalries } from '../components/ProfileRivalries'
import { RatingHistoryChart } from '../components/RatingHistoryChart'
import { ProfileStatCard as StatCard } from '../components/ProfileStatCard'
import { usePlayerProfile } from '../hooks/usePlayerProfile'
import { getRankedMatchResult, getRankedPlacementMatches } from '../lib/rankedMatchHistory'
import { roundRating } from '../lib/ratings'
import { useLeague } from '../context/LeagueContext'
import { PlayerBadgeEditor } from '../components/PlayerBadgeEditor'
import { MatchHistoryRow } from '../components/MatchHistoryRow'

function formatDelta(delta: number): string {
  const rounded = roundRating(delta)
  if (rounded > 0) return `+${rounded}`
  return String(rounded)
}

export function PlayerProfilePage() {
  const {activeSeason} = useSeason()
  useTournamentRealtime(activeSeason?.id)
  const { t, i18n } = useTranslation()
  const { playerId } = useParams<{ playerId: string }>()
  const { league, leaguePath } = useLeague()
  const { data: profile, isError, error, isLoading } = usePlayerProfile(playerId)
  const matchHistoryId = useId()

  if (isError) return <ErrorState message={(error as Error).message} />

  if (isLoading || !profile) {
    return (
      <div>
        <SetupBanner />
        <PageHeader title={t('profile.title')} />
        <p className="text-sm text-slate-400">{t('common.loading')}</p>
      </div>
    )
  }

  const showRatings = !profile.ranked && !usesRanked(league.id)
  const delta = roundRating(profile.ratingDelta)
  const deltaLabel = formatDelta(profile.ratingDelta)

  const matchPoints = profile.history
    .filter((point) => point.matchId)
    .sort((a, b) => {
      const recordedDiff = (b.resultRecordedAt ?? '').localeCompare(
        a.resultRecordedAt ?? '',
      )
      if (recordedDiff !== 0) return recordedDiff

      const seasonDiff =
        (b.seasonStartsAt ?? '').localeCompare(a.seasonStartsAt ?? '') ||
        (b.seasonName ?? '').localeCompare(a.seasonName ?? '')
      if (seasonDiff !== 0) return seasonDiff

      return a.id.localeCompare(b.id)
    })
  const deltasById = new Map<string, number>()
  const placements = profile.ranked ? getRankedPlacementMatches(profile.history) : undefined
  for (let i = 1; showRatings && i < profile.history.length; i++) {
    const prev = profile.history[i - 1]!
    const curr = profile.history[i]!
    if (curr.matchId && !curr.legacy) {
      deltasById.set(curr.id, curr.rating - prev.rating)
    }
  }

  return (
    <div>
      <SetupBanner />
      <div className="mb-4">
        <Link to={leaguePath('/rankings')} className="text-sm font-medium text-emerald-300 hover:text-emerald-200 hover:underline">
          ← {t('profile.backToRankings')}
        </Link>
      </div>
      <PlayerProfileHero
        playerId={profile.id}
        name={profile.name}
        avatarUrl={profile.avatarUrl}
        title={profile.title}
        ranked={profile.ranked}
        rank={profile.rank}
        subtitle={
          !showRatings
            ? t('me.unranked')
            : profile.rank == null
              ? t(profile.provisional ? 'profile.provisionalSubtitle' : 'profile.unrankedSubtitle')
              : t('profile.subtitle', { rank: profile.rank })
        }
      />
      <PlayerBadgeEditor key={`${league.id}:${profile.id}`} playerId={profile.id} badge={profile.title?.label ?? ''} />

      <div className={`mb-6 grid grid-cols-2 gap-3 ${showRatings ? 'sm:grid-cols-4' : ''}`}>
        {showRatings && <>
          <StatCard label={t('profile.rating')} value={String(roundRating(profile.rating))} />
          <StatCard label={t('profile.change')} value={deltaLabel} accent={delta > 0 ? 'up' : delta < 0 ? 'down' : 'neutral'} />
        </>}
        <StatCard
          label={t('profile.record')}
          value={`${profile.wins}-${profile.losses}`}
        />
        <StatCard
          label={t('profile.winRate')}
          value={`${Math.round(profile.winRate * 100)}%`}
        />
      </div>

      <ProfileFunStats stats={showRatings ? profile.funStats : { ...profile.funStats, biggestSwing: null }} playerName={profile.name} />
      <ProfileRivalries playerName={profile.name} rivalries={profile.rivalries} />

      <section className="mb-6 rounded-xl border border-slate-700/80 bg-[#0b111e] p-4 shadow-md sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-white">{t('profile.formTitle')}</h2>
          {showRatings && (<p className="text-xs text-slate-400">
            {t('profile.confidence', { rd: roundRating(profile.ratingDeviation) })}
          </p>)}
        </div>
        {profile.form.length === 0 ? (
          <p className="text-sm text-slate-400">{t('profile.noMatches')}</p>
        ) : (
          <div className="flex gap-2">
            {profile.form.map((result, index) => (
              <span
                key={`${result}-${index}`}
                className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white ${
                  result === 'W' ? 'bg-emerald-600' : 'bg-rose-600'
                }`}
              >
                {result}
              </span>
            ))}
          </div>
        )}
      </section>

      {showRatings && <section className="mb-6 rounded-xl border border-slate-700/80 bg-[#0b111e] p-4 shadow-md sm:p-5">
        <h2 className="mb-3 text-lg font-semibold text-white">
          {t('profile.historyTitle')}
        </h2>
        <RatingHistoryChart points={profile.history} />
      </section>}

      <section className="rounded-xl border border-slate-700/80 bg-[#0b111e] p-4 shadow-md sm:p-5">
        <h2 className="mb-3 text-lg font-semibold text-white">
          {t('profile.matchesTitle')}
        </h2>
        {matchPoints.length === 0 ? (
          <p className="text-sm text-slate-400">{t('profile.noMatches')}</p>
        ) : (
          <ul className="grid gap-2">
            {matchPoints.map((point) => {
              const matchDelta = deltasById.get(point.id)
              const round = point.roundNumber != null ? t('personal.round', { number: point.roundNumber }) : null
              const rankedResult = point.result && point.matchId
                ? getRankedMatchResult(profile.ranked, point.matchId, i18n.language, placements?.has(point.matchId))
                : null
              return (
                <MatchHistoryRow
                  key={point.id}
                  accordionName={matchHistoryId}
                  outcome={point.result}
                  matchDate={point.resultRecordedAt}
                  context={[point.seasonName, round].filter(Boolean).join(' · ')}
                  score={point.matchScore ?? null}
                  playerName={profile.name}
                  partnerNames={point.partnerName ? [point.partnerName] : []}
                  opponentNames={point.opponentNames}
                  rating={showRatings
                    ? { kind: 'rating', total: point.legacy ? null : point.rating, change: matchDelta ?? null }
                    : { kind: 'ranked', result: rankedResult }}
                />
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
