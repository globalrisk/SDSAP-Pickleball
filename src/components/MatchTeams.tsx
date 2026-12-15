import { SquadButton } from './SquadLineups'
import { useSeason } from '../context/SeasonContext'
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
}

export function MatchTeams({ match, rankingsById, honors, left, right, showScore = false }: MatchTeamsProps) {
  const { t } = useTranslation()
  const { selectedSeason } = useSeason()
  const themed = left.hasHonor || right.hasHonor
  const homeScore = match.home_score ?? '–'
  const awayScore = match.away_score ?? '–'

  return (
    <div
      className="relative isolate overflow-hidden bg-[#090d16] sm:grid sm:min-h-[120px] sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center sm:gap-3 sm:px-4 sm:py-4"
      style={
        themed
          ? ({
              backgroundColor: '#090b10',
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
        const accentColor = team.color || (home ? '#10b981' : '#38bdf8')

        return (
          <Fragment key={side}>
            <div
              data-match-side={side}
              className={`relative isolate z-10 flex min-w-0 items-center justify-between gap-2.5 overflow-hidden bg-[#090d16] border-l-[3px] px-3 py-3 sm:block sm:overflow-visible sm:bg-transparent sm:py-0 ${
                home
                  ? 'sm:col-start-1 sm:row-start-1 sm:border-l-[2.5px] sm:pl-2.5 sm:pr-0'
                  : 'sm:col-start-3 sm:row-start-1 sm:border-l-0 sm:border-r-[2.5px] sm:pl-0 sm:pr-2.5 sm:text-right'
              }`}
              style={
                home
                  ? { borderLeftColor: accentColor }
                  : { borderLeftColor: accentColor, borderRightColor: accentColor }
              }
            >
              <MatchSideBackdrop honor={home ? left : right} side={side} compact />
              <div className={`relative z-10 min-w-0 flex-1 ${(home ? left : right).hasHonor ? 'max-w-[65%] sm:max-w-none' : ''}`}>
                {match.mixer_sequence_number == null && <div
                  className={`mb-1.5 flex items-center gap-1.5 text-[10.5px] font-extrabold tracking-wider uppercase [overflow-wrap:anywhere] drop-shadow-[0_1px_5px_rgba(0,0,0,0.95)] ${
                    !home ? 'sm:justify-end' : ''
                  } ${winner ? 'text-emerald-300' : 'text-slate-300'}`}
                >
                  <span
                    aria-hidden="true"
                    className={`size-1.5 shrink-0 rounded-full ring-1 ring-white/25 ${!home ? 'sm:order-2' : ''}`}
                    style={{ backgroundColor: accentColor }}
                  />
                  {selectedSeason?.format === 'team_duel' && selectedSeason.id === match.season_id
                    ? <SquadButton key={team.id} id={team.id} name={team.name}
                        meta={{ rankingsById, honors, isRankedLeagueBoard: Boolean(rankingsById.values().next().value?.ranked) }} />
                    : <span>{team.name}</span>}
                </div>}
                <div className="space-y-2">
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
                      />
                    )
                  })}
                </div>
              </div>

              {showScore ? (
                <span
                  data-match-team-score
                  aria-label={t('matches.teamScore', { name: team.name, score })}
                  className={`relative z-10 min-w-10 shrink-0 rounded-lg border bg-[#070a12]/85 px-2 py-1.5 text-center text-xl leading-none font-black tabular-nums backdrop-blur-[3px] sm:hidden ${
                    winner
                      ? 'border-emerald-400/45 text-emerald-300'
                      : 'border-slate-700/80 text-slate-100'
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
                  background: themed
                    ? 'linear-gradient(90deg, rgba(148,163,184,0.12), rgba(234,183,106,0.52) 50%, rgba(148,163,184,0.12))'
                    : 'rgba(51, 65, 85, 0.55)',
                }}
              >
                {!showScore ? (
                  <span
                    className={`font-serif-crest rounded-full border bg-[#080c15] px-2.5 py-0.5 text-[9.5px] font-black tracking-widest uppercase shadow-md ${
                      themed
                        ? 'border-[#eab76a]/55 text-[#fef3c7]'
                        : 'border-slate-700 text-slate-400'
                    }`}
                  >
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
          className={`relative z-20 hidden rounded-xl border bg-[#070a12]/92 px-3 py-1.5 text-center text-xl font-black tracking-tight text-white tabular-nums shadow-lg sm:col-start-2 sm:row-start-1 sm:block ${
            themed ? 'border-[#eab76a]/55' : 'border-slate-700'
          }`}
        >
          {homeScore} : {awayScore}
        </div>
      ) : (
        <span
          className={`font-serif-crest relative z-20 hidden size-9.5 place-items-center rounded-full border bg-[#070a12]/94 text-[11px] font-black tracking-wider uppercase shadow-lg sm:col-start-2 sm:row-start-1 sm:grid ${
            themed ? 'border-[#eab76a]/65 text-[#fef3c7]' : 'border-slate-700 text-slate-300'
          }`}
        >
          {t('common.vs')}
        </span>
      )}
    </div>
  )
}
