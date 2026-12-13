import { usesRanked } from '../lib/ranked'
import { useTournamentRealtime } from '../hooks/useTournamentRealtime'
import { useSeason } from '../context/SeasonContext'
import { Progress, RankChart } from '../components/Ranked'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ErrorState, PageHeader, SetupBanner } from '../components/Layout'
import { PlayerTitleBadge } from '../components/PlayerTitleBadge'
import { PlayerAvatar } from '../components/PlayerAvatar'
import { ProfileFunStats } from '../components/ProfileFunStats'
import { ProfileRivalries } from '../components/ProfileRivalries'
import { RatingHistoryChart } from '../components/RatingHistoryChart'
import { ProfileStatCard as StatCard } from '../components/ProfileStatCard'
import { usePlayerProfile } from '../hooks/usePlayerProfile'
import { formatMatchDate } from '../lib/formatDate'
import { roundRating } from '../lib/ratings'
import { useLeague } from '../context/LeagueContext'
import { PlayerSkills } from '../components/PlayerSkills'
import { PlayerBadgeEditor } from '../components/PlayerBadgeEditor'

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

  const pending = usesRanked(league.id) && !profile.ranked
  const delta = roundRating(profile.ratingDelta)
  const deltaLabel = formatDelta(profile.ratingDelta)

  const matchPoints = profile.history
    .filter((point) => point.matchId)
    .slice()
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
  for (let i = 1; i < profile.history.length; i++) {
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
      <div className="mb-5 flex items-center gap-4 sm:mb-6">
        <PlayerAvatar name={profile.name} avatarUrl={profile.avatarUrl} size="xl" />
        <div className="min-w-0 flex-1">
          <h1 tabIndex={-1} className="break-words text-xl font-bold text-white sm:text-2xl">{profile.name}</h1>
          <p className="mt-1 text-sm text-emerald-300/90">
            {pending ? 'RP —' : profile.ranked ? (profile.rank ? '#' + profile.rank : '—') :
              profile.rank == null
                ? t(profile.provisional ? 'profile.provisionalSubtitle' : 'profile.unrankedSubtitle')
                : t('profile.subtitle', { rank: profile.rank })
            }
          </p>
        </div>
      </div>
      {profile.title ? (
        <div className="mb-6 -mt-2">
          <PlayerTitleBadge title={profile.title} size="md" />
        </div>
      ) : null}
      {profile.ranked && <Progress name={profile.name} avatarUrl={profile.avatarUrl} s={profile.ranked}/>}
      <PlayerBadgeEditor key={`${league.id}:${profile.id}`} playerId={profile.id} badge={profile.title?.label ?? ''} />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {!pending && !(profile.ranked && profile.provisional) && <><StatCard label={profile.ranked ? 'RP' : t('profile.rating')} value={String(roundRating(profile.rating))} />
        <StatCard
          label={profile.ranked ? 'Δ RP' : t('profile.change')}
          value={deltaLabel}
          accent={delta > 0 ? 'up' : delta < 0 ? 'down' : 'neutral'}
        />
        </>}<StatCard
          label={t('profile.record')}
          value={`${profile.wins}-${profile.losses}`}
        />
        <StatCard
          label={t('profile.winRate')}
          value={`${Math.round(profile.winRate * 100)}%`}
        />
      </div>

      <div className="mb-6"><PlayerSkills key={profile.id} playerId={profile.id} /></div>
      <ProfileFunStats stats={profile.funStats} playerName={profile.name} />
      <ProfileRivalries playerName={profile.name} rivalries={profile.rivalries} />

      <section className="mb-6 rounded-xl border border-slate-700/80 bg-[#0b111e] p-4 shadow-md sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-white">{t('profile.formTitle')}</h2>
          {!pending && !profile.ranked && (<p className="text-xs text-slate-400">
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

      {!pending && <section className="mb-6 rounded-xl border border-slate-700/80 bg-[#0b111e] p-4 shadow-md sm:p-5">
        <h2 className="mb-3 text-lg font-semibold text-white">
          {profile.ranked ? 'RP' : t('profile.historyTitle')}
        </h2>
        {profile.ranked ? <RankChart key={profile.id} profile={profile}/> : <RatingHistoryChart points={profile.history} />}
      </section>}

      <section className="rounded-xl border border-slate-700/80 bg-[#0b111e] p-4 shadow-md sm:p-5">
        <h2 className="mb-3 text-lg font-semibold text-white">
          {t('profile.matchesTitle')}
        </h2>
        {matchPoints.length === 0 ? (
          <p className="text-sm text-slate-400">{t('profile.noMatches')}</p>
        ) : (
          <ul className="divide-y divide-slate-800/80">
            {matchPoints.map((point) => {
              const deltaValue = deltasById.get(point.id)
              const dateLabel = formatMatchDate(point.resultRecordedAt, i18n.language)
              return (
                <li
                  key={point.id}
                  className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-100">
                      {point.seasonName ? (
                        <span className="text-slate-400">{point.seasonName} · </span>
                      ) : null}
                      <span
                        className={
                          point.result === 'W' ? 'text-emerald-300' : 'text-rose-400'
                        }
                      >
                        {point.result}
                      </span>
                      {point.scoreLabel ? ` · ${point.scoreLabel}` : ''}
                      {dateLabel ? ` · ${dateLabel}` : ''}
                    </p>
                    <p className="truncate text-xs text-slate-400">
                      {point.partnerName
                        ? t('profile.withPartner', { name: point.partnerName })
                        : null}
                      {point.opponentNames.length > 0
                        ? ` · ${t('profile.vsOpponents', { names: point.opponentNames.join(', ') })}`
                        : null}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold text-emerald-300">
                      {point.legacy ? '—' : roundRating(point.rating)}
                    </p>
                    {deltaValue != null && (
                      <p
                        className={`text-xs font-semibold ${
                          deltaValue > 0
                            ? 'text-emerald-300'
                            : deltaValue < 0
                              ? 'text-rose-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {formatDelta(deltaValue)}
                      </p>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
