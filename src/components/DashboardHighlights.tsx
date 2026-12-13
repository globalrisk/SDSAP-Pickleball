import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { LeagueHighlights } from '../lib/engagement'
import { formatMatchDate } from '../lib/formatDate'
import { useLeague } from '../context/LeagueContext'
import { useSeason } from '../context/SeasonContext'

interface DashboardHighlightsProps {
  highlights: LeagueHighlights
}

export function DashboardHighlights({ highlights }: DashboardHighlightsProps) {
  const { t, i18n } = useTranslation()
  const { leaguePath } = useLeague()
  const { selectedSeason } = useSeason()
  const { hotStreak, closestMatch, recentUpset } = highlights
  // Team Duel's scoreboard uses all games for the season forecast.
  const showClosestMatch = !!closestMatch && selectedSeason?.format !== 'team_duel'

  if (!hotStreak && !showClosestMatch && !recentUpset) {
    return null
  }

  return (
    <section className="mb-8">
      <h2 className="mb-3 text-lg font-semibold text-white">
        {t('dashboard.highlightsTitle')}
      </h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {hotStreak && (
          <HighlightCard
            eyebrow={t('dashboard.hotStreakLabel')}
            title={
              <Link
                to={leaguePath(`/players/${hotStreak.playerId}`)}
                className="text-emerald-300 underline-offset-2 hover:text-emerald-200 hover:underline"
              >
                {hotStreak.playerName}
              </Link>
            }
            detail={t('dashboard.hotStreakDetail', { count: hotStreak.count })}
          />
        )}
        {showClosestMatch && closestMatch ? (
          <HighlightCard
            eyebrow={t('dashboard.mustWatchLabel')}
            title={`${closestMatch.match.home_team.name} vs ${closestMatch.match.away_team.name}`}
            detail={t('dashboard.mustWatchDetail', {
              home: closestMatch.match.home_team.name,
              percent: closestMatch.homePercent,
            })}
            to={leaguePath('/matches')}
          />
        ) : null}
        {recentUpset && (
          <HighlightCard
            eyebrow={t('dashboard.upsetLabel')}
            title={t('dashboard.upsetTitle', {
              winner: recentUpset.winnerName,
              loser: recentUpset.loserName,
            })}
            detail={t('dashboard.upsetDetail', {
              percent: recentUpset.winnerPercent,
              score: recentUpset.scoreLabel ?? '—',
              date: (() => {
                const label = formatMatchDate(
                  recentUpset.match.result_recorded_at,
                  i18n.language,
                )
                return label ? ` · ${label}` : ''
              })(),
            })}
            to={leaguePath('/matches')}
          />
        )}
      </div>
    </section>
  )
}

function HighlightCard({
  eyebrow,
  title,
  detail,
  to,
}: {
  eyebrow: string
  title: ReactNode
  detail: string
  to?: string
}) {
  const body = (
    <>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-300">
        {eyebrow}
      </p>
      <p className="mt-1 text-base font-bold text-white">{title}</p>
      <p className="mt-1 text-sm text-slate-400">{detail}</p>
    </>
  )

  if (to) {
    return (
      <Link
        to={to}
        className="block rounded-xl border border-slate-700/80 bg-gradient-to-br from-[#0e1928] to-[#0b111e] p-4 shadow-md transition-colors hover:border-emerald-400/40"
      >
        {body}
      </Link>
    )
  }

  return (
    <div className="rounded-xl border border-slate-700/80 bg-gradient-to-br from-[#0e1928] to-[#0b111e] p-4 shadow-md">
      {body}
    </div>
  )
}
