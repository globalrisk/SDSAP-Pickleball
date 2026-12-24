import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { LeagueHighlights } from '../lib/engagement'
import { formatMatchDate } from '../lib/formatDate'
import { useLeague } from '../context/LeagueContext'
import { useSeason } from '../context/SeasonContext'
import { Card, CardLink, SectionHeader } from './ui'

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
    <section className="mb-6">
      <SectionHeader title={t('dashboard.highlightsTitle')} />
      <div className="grid gap-4 sm:grid-cols-3">
        {hotStreak && (
          <HighlightCard
            eyebrow={t('dashboard.hotStreakLabel')}
            title={
              <Link
                to={leaguePath(`/players/${hotStreak.playerId}`)}
                className="text-[#34D399] underline underline-offset-4 hover:text-[#6EE7B7]"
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
      <p className="text-xs font-bold tracking-wider text-[#34D399] uppercase">
        {eyebrow}
      </p>
      <p className="ds-card-title mt-1.5">{title}</p>
      <p className="mt-1 text-sm text-[#B6C2D4]">{detail}</p>
    </>
  )

  if (to) {
    return (
      <CardLink to={to} tone="default">
        {body}
      </CardLink>
    )
  }

  return <Card tone="default">{body}</Card>
}
