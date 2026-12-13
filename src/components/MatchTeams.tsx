import { useTranslation } from 'react-i18next'
import type { SideHonorSummary } from '../hooks/useMatchPlayerMeta'
import type { RankingHonors } from '../lib/rankingHonors'
import type { MatchWithTeams, PlayerRankingRow } from '../types'
import { MatchPlayerRow, MatchSideBackdrop } from './MatchHonorFx'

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
  const themed = left.hasHonor || right.hasHonor
  const homeScore = match.home_score ?? '–'
  const awayScore = match.away_score ?? '–'
  return (
    <div className="relative z-20 grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center sm:gap-3">
      {(['home', 'away'] as const).map(side => {
        const home = side === 'home'
        const team = home ? match.home_team : match.away_team
        const honor = home ? left : right
        const score = home ? homeScore : awayScore
        const winner = showScore && match.winner_team_id === team.id
        return (
          <div
            key={side}
            data-match-side={side}
            className={`relative isolate grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 overflow-hidden rounded-lg border border-slate-700/70 border-l-2 bg-[#101827] px-2.5 py-2 sm:block sm:overflow-visible sm:rounded-none sm:border-0 sm:bg-transparent sm:py-0 ${home ? 'sm:col-start-1 sm:row-start-1 sm:border-l-2 sm:pr-0' : 'sm:col-start-3 sm:row-start-1 sm:border-r-2 sm:pl-0 sm:text-right'}`}
            style={home
              ? { borderLeftColor: team.color || '#10b981' }
              : { borderLeftColor: team.color || '#38bdf8', borderRightColor: team.color || '#38bdf8' }}
          >
            <MatchSideBackdrop honor={honor} side={side} compact />
            <div className={`relative col-start-1 row-start-1 text-[11px] font-extrabold tracking-wider uppercase [overflow-wrap:anywhere] sm:mb-1.5 ${winner ? 'text-emerald-300' : 'text-slate-300'}`}>
              {team.name}
            </div>
            {showScore && (
              <span
                data-match-team-score
                aria-label={t('matches.teamScore', { name: team.name, score })}
                className={`relative col-start-2 row-span-2 row-start-1 min-w-8 text-center text-2xl leading-none font-black tabular-nums sm:hidden ${winner ? 'text-emerald-300' : 'text-slate-100'}`}
              >
                {score}
              </span>
            )}
            <div className="relative col-start-1 row-start-2 grid min-w-0 gap-x-3 [@media(min-width:350px)]:grid-cols-2 sm:grid-cols-1 sm:gap-y-1.5">
              {team.players?.map((player, index) => (
                <MatchPlayerRow
                  key={`${player.pool_player_id ?? player.name}-${index}`}
                  name={player.name}
                  poolPlayerId={player.pool_player_id}
                  ranking={player.pool_player_id ? rankingsById.get(player.pool_player_id) : undefined}
                  honor={player.pool_player_id ? honors.byPlayerId[player.pool_player_id] : undefined}
                  alignEnd={!home}
                  showBetting={Boolean(honor.primaryEntry?.betting)}
                />
              ))}
            </div>
          </div>
        )
      })}
      {showScore ? (
        <div className={`hidden rounded-xl border bg-[#070a12]/90 px-2.5 py-1.5 text-center text-xl font-black tracking-tight text-white tabular-nums shadow-lg sm:col-start-2 sm:row-start-1 sm:block ${themed ? 'border-[#d4b678]/50' : 'border-slate-700'}`}>
          {homeScore} : {awayScore}
        </div>
      ) : (
        <span className={`font-serif-crest hidden size-9 place-items-center rounded-full border bg-[#090d18]/95 text-[11px] font-black tracking-wider shadow-lg sm:col-start-2 sm:row-start-1 sm:grid ${themed ? 'border-[#d4b678]/70 text-[#f4e4bc]' : 'border-slate-700 text-slate-300'}`}>
          {t('common.vs')}
        </span>
      )}
    </div>
  )
}
