import { useId } from 'react'
import { usesRanked } from '../lib/ranked'
import { useTournamentRealtime } from '../hooks/useTournamentRealtime'
import { useSeason } from '../context/SeasonContext'
import { useParams } from 'react-router-dom'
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
import { ButtonLink, Card, LoadingPanel } from '../components/ui'

function formatDelta(delta: number): string {
  const rounded = roundRating(delta)
  if (rounded > 0) return `+${rounded}`
  return String(rounded)
}

export function PlayerProfilePage() {
  const { activeSeason } = useSeason()
  useTournamentRealtime(activeSeason?.id)
  const { t, i18n } = useTranslation()
  const { playerId } = useParams<{ playerId: string }>()
  const { league, leaguePath } = useLeague()
  const { data: profile, isError, error, isLoading } = usePlayerProfile(playerId)
  const matchHistoryId = useId()

  if (isError) return <ErrorState message={(error as Error).message} />

  if (isLoading || !profile) {
    return (
      <div className="space-y-6">
        <SetupBanner />
        <PageHeader title={t('profile.title')} />
        <LoadingPanel label={t('common.loading')} />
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
    <div className="space-y-6">
      <SetupBanner />
      <div>
        <ButtonLink to={leaguePath('/rankings')} variant="secondary" size="md">
          ← {t('profile.backToRankings')}
        </ButtonLink>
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

      <div className={`grid grid-cols-2 gap-3 ${showRatings ? 'sm:grid-cols-4' : ''}`}>
        {showRatings && (
          <>
            <StatCard label={t('profile.rating')} value={String(roundRating(profile.rating))} />
            <StatCard label={t('profile.change')} value={deltaLabel} accent={delta > 0 ? 'up' : delta < 0 ? 'down' : 'neutral'} />
          </>
        )}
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

      <Card as="section" tone="default" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="ds-section-title">{t('profile.formTitle')}</h2>
          {showRatings && (
            <p className="text-xs font-medium text-[#B6C2D4]">
              {t('profile.confidence', { rd: roundRating(profile.ratingDeviation) })}
            </p>
          )}
        </div>
        {profile.form.length === 0 ? (
          <p className="text-sm text-[#B6C2D4]">{t('profile.noMatches')}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {profile.form.map((result, index) => (
              <span
                key={`${result}-${index}`}
                className={`flex size-9 items-center justify-center rounded-xl border text-sm font-extrabold ${
                  result === 'W'
                    ? 'border-[#34D399]/50 bg-emerald-950/80 text-[#34D399]'
                    : 'border-[#F87171]/50 bg-rose-950/80 text-[#F87171]'
                }`}
              >
                {result}
              </span>
            ))}
          </div>
        )}
      </Card>

      {showRatings && (
        <Card as="section" tone="default" className="space-y-3">
          <h2 className="ds-section-title">{t('profile.historyTitle')}</h2>
          <RatingHistoryChart points={profile.history} />
        </Card>
      )}

      <Card as="section" tone="default" className="space-y-3">
        <h2 className="ds-section-title">{t('profile.matchesTitle')}</h2>
        {matchPoints.length === 0 ? (
          <p className="text-sm text-[#B6C2D4]">{t('profile.noMatches')}</p>
        ) : (
          <ul className="grid gap-2.5">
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
      </Card>
    </div>
  )
}
