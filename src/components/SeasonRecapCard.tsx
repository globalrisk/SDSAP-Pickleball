import { type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { formatMatchDate } from '../lib/formatDate'
import { usesRanked } from '../lib/ranked'
import type { SeasonRecap, SeasonRecapTeamAward } from '../types'
import { useLeague } from '../context/LeagueContext'
import { MixerStandings } from './MixerStandings'

interface SeasonRecapCardProps {
  recap: SeasonRecap
}

export function SeasonRecapCard({ recap }: SeasonRecapCardProps) {
  const { t, i18n } = useTranslation()
  const { league, leaguePath } = useLeague()
  const { mixer } = recap
  const ranked = usesRanked(league.id)

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-700/80 bg-gradient-to-br from-[#0e1928] via-[#0b111e] to-[#17120a] p-5 shadow-xl sm:p-6">
      <div className="mb-5 border-b border-slate-800 pb-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-300">
          {t('recap.eyebrow')}
        </p>
        <h2 className="mt-1 text-2xl font-bold text-white">{recap.seasonName}</h2>
        {recap.isPartial ? (
          <p className="mt-2 rounded-lg border border-amber-400/35 bg-amber-950/45 px-3 py-2 text-xs text-amber-200">
            {t('recap.partialNotice')}
          </p>
        ) : null}
      </div>

      {mixer ? (
        <section className="mb-5">
          <h3 className="mb-2 font-bold text-amber-300">{t('mixerResults.podium')}</h3>
          <MixerStandings rows={mixer.podium} />
          <p className="mt-3 text-sm text-slate-300">
            {t('mixerResults.totals', { players: mixer.playerCount, games: mixer.completedCount, points: mixer.totalPoints })}
          </p>
        </section>
      ) : (
        <div className="mb-5 grid gap-3 sm:grid-cols-2">
          <TeamPodium
            label={t(recap.format === 'team_duel' ? recap.champions.length > 1 ? 'leagueDuel.jointChampions' : 'leagueDuel.squadChampions' : 'recap.champion')}
            teams={recap.champions}
            tone="gold"
          />
          <TeamPodium
            label={t('recap.runnerUp')}
            teams={recap.runnersUp}
            tone="silver"
          />
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {recap.mvp ? (
          <AwardTile
            eyebrow={t('recap.mvp')}
            title={
              <Link
                to={leaguePath(`/players/${recap.mvp.playerId}`)}
                className="text-emerald-300 underline-offset-2 hover:text-emerald-200 hover:underline"
              >
                {recap.mvp.playerName}
              </Link>
            }
            detail={[
              t(ranked ? 'recap.rankedMvpDetail' : 'recap.mvpDetail', recap.mvp.detailParams),
              recap.mvp.detailParams.championBonus
                ? t(mixer ? 'mixerResults.bonus' : 'recap.mvpChampBonus')
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            note={t(mixer ? 'mixerResults.mvpMethod' : 'recap.mvpMethod')}
          />
        ) : (
          <AwardTile eyebrow={t('recap.mvp')} title={t('recap.none')} />
        )}

        {recap.mostImproved ? (
          <AwardTile
            eyebrow={t('recap.mostImproved')}
            title={
              <Link
                to={leaguePath(`/players/${recap.mostImproved.playerId}`)}
                className="text-emerald-300 underline-offset-2 hover:text-emerald-200 hover:underline"
              >
                {recap.mostImproved.playerName}
              </Link>
            }
            detail={ranked
              ? t('rankings.ratedMatches', { count: Number(recap.mostImproved.detailParams.played) })
              : t('recap.mostImprovedDetail', recap.mostImproved.detailParams)}
          />
        ) : (
          <AwardTile eyebrow={t('recap.mostImproved')} title={t('recap.none')} />
        )}

        {mixer?.bestPair && (
          <AwardTile
            eyebrow={t('recap.bestPartnership')}
            title={mixer.bestPair.names}
            detail={t('standings.record', { wins: mixer.bestPair.wins, losses: mixer.bestPair.losses })}
          />
        )}
        {!mixer && recap.format !== 'team_duel' ? recap.bestPartnership ? (
          <AwardTile
            eyebrow={t('recap.bestPartnership')}
            title={recap.bestPartnership.teamName}
            detail={t('recap.bestPartnershipDetail', {
              players: recap.bestPartnership.playerNames.join(' & '),
              wins: recap.bestPartnership.wins,
              losses: recap.bestPartnership.losses,
            })}
          />
        ) : (
          <AwardTile eyebrow={t('recap.bestPartnership')} title={t('recap.none')} />
        ) : null}

        {mixer ? (
          <AwardTile
            eyebrow={t('mixerResults.closest')}
            title={mixer.closestMatch ? `${mixer.closestMatch.home} · ${mixer.closestMatch.away}` : t('recap.none')}
            detail={mixer.closestMatch?.score}
          />
        ) : recap.biggestUpset ? (
          <AwardTile
            eyebrow={t('recap.biggestUpset')}
            title={t('recap.upsetTitle', {
              winner: recap.biggestUpset.winnerTeamName,
              loser: recap.biggestUpset.loserTeamName,
            })}
            detail={t('recap.upsetDetail', {
              percent: recap.biggestUpset.winnerPercent,
              score: recap.biggestUpset.scoreLabel ?? '—',
              date: (() => {
                const label = formatMatchDate(
                  recap.biggestUpset.resultRecordedAt,
                  i18n.language,
                )
                return label ? ` · ${label}` : ''
              })(),
            })}
          />
        ) : (
          <AwardTile eyebrow={t('recap.biggestUpset')} title={t('recap.none')} />
        )}
      </div>

      <p className="mt-5 text-center text-[11px] text-slate-500">{t('recap.footer')}</p>
    </div>
  )
}

function TeamPodium({
  label,
  teams,
  tone,
}: {
  label: string
  teams: SeasonRecapTeamAward[]
  tone: 'gold' | 'silver'
}) {
  const { t } = useTranslation()
  const shell =
    tone === 'gold'
      ? 'border-amber-400/40 bg-amber-950/30'
      : 'border-slate-500/45 bg-slate-800/45'

  if (teams.length === 0) {
    return (
      <div className={`rounded-xl border px-4 py-3 ${shell}`}>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
          {label}
        </p>
        <p className="mt-1 font-semibold text-slate-300">{t('recap.none')}</p>
      </div>
    )
  }

  return (
    <div className={`rounded-xl border px-4 py-3 ${shell}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
        {label}
      </p>
      <div className="mt-1 space-y-2">
        {teams.map((team) => (
          <div key={team.teamId}>
            <p className="text-lg font-bold text-white">{team.teamName}</p>
            <p className="text-xs text-slate-300">
              {team.playerNames.join(' & ')} · {t('standings.record', {
                wins: team.wins,
                losses: team.losses,
              })}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}

function AwardTile({
  eyebrow,
  title,
  detail,
  note,
}: {
  eyebrow: string
  title: ReactNode
  detail?: string
  note?: string
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-[#070a12]/80 px-4 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-300">
        {eyebrow}
      </p>
      <div className="mt-1 break-words text-base font-bold text-white">{title}</div>
      {detail ? <p className="mt-1 text-xs text-slate-300">{detail}</p> : null}
      {note ? <p className="mt-2 text-[11px] italic text-slate-400">{note}</p> : null}
    </div>
  )
}
