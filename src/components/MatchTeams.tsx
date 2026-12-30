import { SquadButton } from './SquadLineups'
import { useSeason } from '../context/SeasonContext'
import { useLeagueHolidayTheme } from '../features/holiday-theme/LeagueHolidayThemeContext'
import { Fragment, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { matchCardFallbackBg, type SideHonorSummary } from '../hooks/useMatchPlayerMeta'
import type { RankingHonors } from '../lib/rankingHonors'
import type { MatchWithTeams, PlayerRankingRow } from '../types'
import { MatchHonorBackdrop, MatchPlayerRow, MatchSideBackdrop } from './MatchHonorFx'

interface MatchTeamsProps {
  match: MatchWithTeams
  rankingsById: Map<string, PlayerRankingRow>
  honors: RankingHonors
  left: SideHonorSummary
  right: SideHonorSummary
  showScore?: boolean
  muted?: boolean
  showPresence?: boolean
}

export function MatchTeams({
  match,
  rankingsById,
  honors,
  left,
  right,
  showScore = false,
  muted = false,
  showPresence = false,
}: MatchTeamsProps) {
  const { t } = useTranslation()
  const { selectedSeason } = useSeason()
  const { quietHonors } = useLeagueHolidayTheme()
  const themed = !muted && !quietHonors && (left.hasHonor || right.hasHonor)
  const homeScore = match.home_score ?? '–'
  const awayScore = match.away_score ?? '–'

  return (
    <div
      className={`relative isolate overflow-hidden sm:grid sm:min-h-[128px] sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center sm:gap-4 sm:px-5 sm:py-4 ${
        muted ? 'bg-[#09101C]' : 'bg-[#111C2E]'
      }`}
      style={
        themed
          ? ({
              backgroundColor: '#0C1422',
              backgroundImage: matchCardFallbackBg(left, right),
            } as CSSProperties)
          : undefined
      }
    >
      {themed ? <MatchHonorBackdrop left={left} right={right} /> : null}

      {(['home', 'away'] as const).map((side) => {
        const home = side === 'home'
        const team = home ? match.home_team : match.away_team
        const score = home ? homeScore : awayScore
        const winner = showScore && match.winner_team_id === team.id
        const accentColor = muted ? '#475569' : (team.color || (home ? '#34D399' : '#38BDF8'))

        return (
          <Fragment key={side}>
            <div
              data-match-side={side}
              className={`relative isolate z-10 flex min-w-0 items-center justify-between gap-3 overflow-hidden border-l-[3px] px-4 py-3.5 sm:block sm:overflow-visible sm:bg-transparent sm:py-0 ${
                muted ? 'bg-[#09101C]' : 'bg-[#111C2E]'
              } ${
                home
                  ? 'sm:col-start-1 sm:row-start-1 sm:border-l-[3px] sm:pl-3 sm:pr-0'
                  : 'sm:col-start-3 sm:row-start-1 sm:border-l-0 sm:border-r-[3px] sm:pl-0 sm:pr-3 sm:text-right'
              }`}
              style={
                home
                  ? { borderLeftColor: accentColor }
                  : { borderLeftColor: accentColor, borderRightColor: accentColor }
              }
            >
              {!muted && !quietHonors ? <MatchSideBackdrop honor={home ? left : right} side={side} compact /> : null}
              <div className={`relative z-10 min-w-0 flex-1 ${!muted && !quietHonors && (home ? left : right).hasHonor ? 'max-w-[65%] sm:max-w-none' : ''}`}>
                {match.mixer_sequence_number == null && <div
                  className={`mb-1.5 flex items-center gap-1.5 text-xs font-extrabold tracking-wider uppercase [overflow-wrap:anywhere] ${
                    quietHonors ? '' : 'drop-shadow-[0_1px_5px_rgba(0,0,0,0.95)]'
                  } ${
                    !home ? 'sm:justify-end' : ''
                  } ${winner ? 'text-[#34D399]' : 'text-[#B6C2D4]'}`}
                >
                  <span
                    aria-hidden="true"
                    className={`size-2 shrink-0 rounded-full ring-1 ring-white/25 ${!home ? 'sm:order-2' : ''}`}
                    style={{ backgroundColor: accentColor }}
                  />
                  {selectedSeason?.format === 'team_duel' && selectedSeason.id === match.season_id
                    ? <SquadButton key={team.id} id={team.id} name={team.name}
                        meta={{ rankingsById, honors, isRankedLeagueBoard: Boolean(rankingsById.values().next().value?.ranked) }} />
                    : <span>{team.name}</span>}
                </div>}
                <div className="space-y-1">
                  {team.players?.map((player, index) => {
                    const id = player.pool_player_id
                    return (
                      <MatchPlayerRow
                        key={`${id ?? player.name}-${index}`}
                        name={player.name}
                        poolPlayerId={id}
                        ranking={id ? rankingsById.get(id) : undefined}
                        honor={id ? honors.byPlayerId[id] : undefined}
                        executioner={id && honors.executioner?.playerId === id ? honors.executioner : undefined}
                        alignEnd={!home}
                        presence={showPresence ? (player.is_present ? 'present' : 'absent') : undefined}
                      />
                    )
                  })}
                </div>
              </div>

              {showScore ? (
                <span
                  data-match-team-score
                  aria-label={t('matches.teamScore', { name: team.name, score })}
                  className={`ds-score relative z-10 min-w-13 shrink-0 rounded-xl border bg-[#080D16]/90 px-3 py-2 text-center backdrop-blur-[3px] sm:hidden ${
                    winner
                      ? 'border-[#34D399]/70 text-[#34D399]'
                      : 'border-[#64748B]/70 text-[#F8FAFC]'
                  }`}
                >
                  {score}
                </span>
              ) : null}
            </div>

            {home ? (
              <div
                aria-hidden="true"
                className="relative z-20 flex h-px items-center justify-center sm:hidden"
                style={{
                  background: quietHonors
                    ? 'var(--color-ds-border-subtle)'
                    : themed
                      ? 'linear-gradient(90deg, rgba(148,163,184,0.16), rgba(234,183,106,0.72) 50%, rgba(148,163,184,0.16))'
                      : 'linear-gradient(90deg, rgba(200,170,110,0.08), rgba(200,170,110,0.48) 50%, rgba(200,170,110,0.08))',
                }}
              >
                {!showScore ? (
                  <span className="ds-hex-vs px-2.5 py-0.5 text-[10px]">
                    {t('common.vs')}
                  </span>
                ) : null}
              </div>
            ) : null}
          </Fragment>
        )
      })}

      {showScore ? (
        <div
          className={`ds-score relative z-20 hidden rounded-md border px-4 py-2 text-center sm:col-start-2 sm:row-start-1 sm:block ${
            quietHonors
              ? 'border-ds-border-subtle bg-ds-elevated text-ds-text'
              : `bg-[#060c17]/95 text-ds-gold-bright shadow-[0_6px_18px_-4px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(240,230,210,0.22)] ${
                  themed ? 'border-[#eab76a]/75' : 'border-ds-gold/55'
                }`
          }`}
        >
          {homeScore} : {awayScore}
        </div>
      ) : (
        <span className="ds-hex-vs relative z-20 hidden size-10 text-xs sm:col-start-2 sm:row-start-1 sm:inline-flex">
          {t('common.vs')}
        </span>
      )}
    </div>
  )
}
