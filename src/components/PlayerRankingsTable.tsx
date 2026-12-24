import { Fragment, useRef, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PlayerTitleBadge } from './PlayerTitleBadge'
import { PlayerAvatar } from './PlayerAvatar'
import { RankingPodium } from './RankingPodium'
import {
  ExclusiveHairlineFrame,
  ExclusiveHonorTags,
  ExclusiveRankMedallion,
  ExclusiveShaderBackdrop,
} from './ExclusiveHonorFx'
import { roundRating } from '../lib/ratings'
import {
  getExecutionerTheme,
  getExclusiveHonorTheme,
  selectPodiumRows,
  visibleBettingHonor,
  type HonorStage,
  type PlayerHonorEntry,
  type RankingHonors,
} from '../lib/rankingHonors'
import type { PlayerRankingRow } from '../types'
import { useLeague } from '../context/LeagueContext'

interface PlayerRankingsTableProps {
  rows: PlayerRankingRow[]
  honors?: RankingHonors
}

function ExclusiveTableRow({
  row,
  to,
  entry,
  executionerStage,
  executionerCount,
}: {
  row: PlayerRankingRow
  to: string
  entry: PlayerHonorEntry
  executionerStage?: HonorStage
  executionerCount?: number
}) {
  const { t } = useTranslation()
  const rowRef = useRef<HTMLAnchorElement>(null)
  const hasEntryVisual = Boolean(
    entry.podium || entry.giantSlayer || entry.frostbite || visibleBettingHonor(entry) || entry.streak,
  )
  const theme =
    !hasEntryVisual && executionerStage
      ? getExecutionerTheme(executionerStage)
      : getExclusiveHonorTheme(entry)
  const isSupreme = theme.frameLevel === 'supreme'
  const isQuiet = theme.frameLevel === 'quiet'

  return (
    <tr data-scroll-row={row.id} data-members={row.id} className="border-b border-black/80 last:border-0">
      <td className="p-0" colSpan={5}>
        <Link
          ref={rowRef}
          to={to}
          data-podium-honor={entry.podium?.kind}
          data-giant-slayer-honor={entry.giantSlayer?.stage}
          data-frostbite-honor={entry.frostbite?.stage}
          data-executioner-honor={executionerStage}
          data-streak-honor={entry.streak?.stage}
          data-betting-honor={visibleBettingHonor(entry)?.stage}
          className={`relative isolate flex items-center gap-0 overflow-hidden bg-[#090b10] ${
            isSupreme ? 'min-h-16' : isQuiet ? 'min-h-12' : 'min-h-14'
          }`}
          style={
            {
              backgroundColor: '#090b10',
              backgroundImage: theme.fallbackBg,
              '--gleam-dur': theme.gleamDur,
            } as CSSProperties
          }
          aria-label={t('rankings.viewProfile', { name: row.name })}
        >
          <ExclusiveShaderBackdrop entry={entry} executionerStage={executionerStage} />
          <ExclusiveHairlineFrame theme={theme} />

          <span className={`relative z-20 px-3.5 ${theme.padYClass}`}>
            <ExclusiveRankMedallion rank={row.rank} entry={entry} executionerStage={executionerStage} />
          </span>

          <PlayerAvatar name={row.name} avatarUrl={row.avatarUrl} size="md" tone="dark" className="relative z-20" />

          <span className={`relative z-20 min-w-0 flex-1 px-3 font-semibold sm:px-4 ${theme.padYClass}`}>
            <span className={`block truncate drop-shadow-[0_1px_5px_rgba(0,0,0,0.98)] ${theme.nameTextClass}`}>
              {row.name}
            </span>
            <span className="mt-1 flex flex-wrap items-start gap-1.5">
              <ExclusiveHonorTags
                entry={entry}
                executionerStage={executionerStage}
                executionerCount={executionerCount}
              />
            </span>
            {row.provisional ? (
              <span
                className="mt-0.5 block text-xs font-normal drop-shadow-[0_1px_4px_rgba(0,0,0,0.98)]"
                style={{ color: theme.deltaTint }}
              >
                {t('rankings.provisional', { count: row.matchesPlayed })}
              </span>
            ) : row.title ? (
              <span className="mt-0.5 block text-xs font-normal">
                <PlayerTitleBadge title={row.title} tone="dark" />
              </span>
            ) : null}
          </span>

          <span className="relative z-20 w-16 shrink-0 px-2 py-3 text-right font-bold tabular-nums text-[#f4f4f8] drop-shadow-[0_1px_5px_rgba(0,0,0,0.98)] sm:w-20 sm:px-4">
            {roundRating(row.rating)}
          </span>
          <span
            className="relative z-20 w-14 shrink-0 px-2 py-3 text-right tabular-nums text-[#b8b6c4] drop-shadow-[0_1px_4px_rgba(0,0,0,0.98)] sm:w-20 sm:px-4"
            title={t('rankings.ratedMatches', { count: row.matchesPlayed })}
          >
            {row.matchesPlayed}
          </span>
          <span
            className="relative z-20 shrink-0 px-3 py-3"
            style={{ color: theme.trimAccent }}
            aria-hidden
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </span>
        </Link>
      </td>
    </tr>
  )
}

export function PlayerRankingsTable({ rows, honors }: PlayerRankingsTableProps) {
  const { t } = useTranslation()
  const { leaguePath } = useLeague()

  if (rows.length === 0) {
    return <p className="text-sm text-slate-400">{t('rankings.empty')}</p>
  }

  const podiumRows = selectPodiumRows(rows, honors)
  const podiumIds = new Set(podiumRows.map((row) => row.id))
  const listRows = rows.filter((row) => !podiumIds.has(row.id))

  return (
    <div>
      <RankingPodium
        rows={podiumRows}
        mode="rating"
        honors={honors}
        playerPath={(id) => leaguePath(`/players/${id}`)}
      />
      {listRows.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-slate-700/75 bg-[#0b111e] text-slate-100 shadow-lg">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-900/90 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
                <th className="px-4 py-3">{t('rankings.rank')}</th>
                <th className="px-4 py-3">{t('rankings.player')}</th>
                <th className="px-4 py-3 text-right">{t('rankings.rating')}</th>
                <th className="px-2 py-3 text-right sm:px-4">
                  {t('rankings.matchesPlayed')}
                </th>
                <th className="w-8 px-2 py-3" aria-hidden />
              </tr>
            </thead>
            <tbody>
              {listRows.map((row, index) => {
                const isInactive = row.status === 'inactive'
                const isUnranked = isInactive || row.provisional
                const previous = listRows[index - 1]
                const sectionLabel =
                  isInactive && previous?.status !== 'inactive'
                    ? t('rankings.inactiveSection')
                    : !isInactive &&
                        row.provisional &&
                        !(previous?.status === 'active' && previous.provisional)
                      ? t('rankings.provisionalSection')
                      : null
                const rankBadge = isUnranked
                  ? 'bg-slate-900 text-slate-500 ring-1 ring-slate-700'
                  : 'bg-slate-800 text-slate-200 ring-1 ring-slate-700'
                const honor = isInactive ? undefined : honors?.byPlayerId[row.id]
                const executionerStage = !isInactive && honors?.executioner?.playerId === row.id ? honors.executioner.stage : undefined
                return (
                  <Fragment key={row.id}>
                    {sectionLabel ? (
                      <tr className="border-y border-slate-800 bg-slate-900/85">
                        <td
                          colSpan={5}
                          className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-400"
                        >
                          {sectionLabel}
                        </td>
                      </tr>
                    ) : null}
                    {honor || executionerStage ? (
                      <ExclusiveTableRow
                        row={row}
                        to={leaguePath(`/players/${row.id}`)}
                        entry={honor ?? { podium: null, streak: null }}
                        executionerStage={executionerStage}
                        executionerCount={honors?.executioner?.playerId === row.id ? honors.executioner.count : undefined}
                      />
                    ) : (
                      <tr data-scroll-row={row.id} data-members={row.id}
                        className={`border-b border-slate-800/80 last:border-0 transition-colors hover:bg-slate-800/50 ${
                          isInactive ? 'opacity-65' : ''
                        }`}
                      >
                        <td className="p-0" colSpan={5}>
                          <Link
                            to={leaguePath(`/players/${row.id}`)}
                            className="flex min-h-12 items-center gap-0 active:bg-slate-800/80"
                            aria-label={t('rankings.viewProfile', { name: row.name })}
                          >
                            <span className="px-4 py-3">
                              <span
                                className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${rankBadge}`}
                              >
                                {row.rank ?? '—'}
                              </span>
                            </span>
                            <span
                              className={`flex min-w-0 flex-1 items-center gap-2.5 px-4 py-3 font-semibold ${
                                isInactive ? 'text-slate-400' : 'text-slate-100'
                              }`}
                            >
                              <PlayerAvatar name={row.name} avatarUrl={row.avatarUrl} size="sm" tone="dark" />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate">{row.name}</span>
                                {isInactive ? (
                                  <span className="mt-0.5 block text-xs font-normal text-slate-500">
                                    {t('rankings.inactive')}
                                  </span>
                                ) : row.provisional ? (
                                  <span className="mt-0.5 block text-xs font-normal text-amber-300">
                                    {t('rankings.provisional', { count: row.matchesPlayed })}
                                  </span>
                                ) : row.title ? (
                                  <span className="mt-0.5 block text-xs font-normal">
                                    <PlayerTitleBadge title={row.title} tone="dark" />
                                  </span>
                                ) : null}
                              </span>
                            </span>
                            <span
                              className={`w-16 shrink-0 px-2 py-3 text-right font-bold tabular-nums sm:w-20 sm:px-4 ${
                                isInactive ? 'text-slate-500' : 'text-slate-100'
                              }`}
                            >
                              {roundRating(row.rating)}
                            </span>
                            <span
                              className={`w-14 shrink-0 px-2 py-3 text-right tabular-nums sm:w-20 sm:px-4 ${
                                isInactive ? 'text-slate-500' : 'text-slate-400'
                              }`}
                              title={t('rankings.ratedMatches', { count: row.matchesPlayed })}
                            >
                              {row.matchesPlayed}
                            </span>
                            <span
                              className={`shrink-0 px-3 py-3 ${
                                isInactive ? 'text-slate-600' : 'text-slate-400'
                              }`}
                              aria-hidden
                            >
                              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                              </svg>
                            </span>
                          </Link>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  )
}
