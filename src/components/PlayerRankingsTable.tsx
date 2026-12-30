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
import { useLeagueHolidayTheme } from '../features/holiday-theme/LeagueHolidayThemeContext'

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
  const { quietHonors } = useLeagueHolidayTheme()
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
    <tr
      data-scroll-row={row.id}
      data-members={row.id}
      className={`block w-full border-b last:border-0 ${quietHonors ? 'border-ds-border-subtle' : 'border-black/80'}`}
    >
      <td className="block w-full p-0">
        <Link
          ref={rowRef}
          to={to}
          data-podium-honor={entry.podium?.kind}
          data-giant-slayer-honor={entry.giantSlayer?.stage}
          data-frostbite-honor={entry.frostbite?.stage}
          data-executioner-honor={executionerStage}
          data-streak-honor={entry.streak?.stage}
          data-betting-honor={visibleBettingHonor(entry)?.stage}
          className={
            quietHonors
              ? 'ds-interactive group relative isolate flex min-h-14 items-center gap-0 overflow-hidden bg-ds-surface hover:bg-ds-elevated'
              : `relative isolate flex items-center gap-0 overflow-hidden bg-[#090b10] ${
                  isSupreme ? 'min-h-16' : isQuiet ? 'min-h-12' : 'min-h-14'
                }`
          }
          style={
            quietHonors
              ? undefined
              : ({
                  backgroundColor: '#090b10',
                  backgroundImage: theme.fallbackBg,
                  '--gleam-dur': theme.gleamDur,
                } as CSSProperties)
          }
          aria-label={t('rankings.viewProfile', { name: row.name })}
        >
          <ExclusiveShaderBackdrop entry={entry} executionerStage={executionerStage} />
          <ExclusiveHairlineFrame theme={theme} />

          <span className={`relative z-20 flex w-12 shrink-0 justify-center px-1.5 sm:w-16 sm:px-4 ${quietHonors ? 'py-3 sm:justify-start' : theme.padYClass}`}>
            <ExclusiveRankMedallion rank={row.rank} entry={entry} executionerStage={executionerStage} />
          </span>

          <span className={`relative z-20 flex min-w-0 flex-1 items-center gap-2 px-1.5 font-semibold sm:gap-2.5 sm:px-4 ${quietHonors ? 'py-3' : theme.padYClass}`}>
            <PlayerAvatar name={row.name} avatarUrl={row.avatarUrl} size="sm" tone="dark" className="shrink-0" />
            <span className="min-w-0 flex-1">
              <span
                className={
                  quietHonors
                    ? 'block truncate font-bold text-ds-text group-hover:text-ds-accent'
                    : `block truncate drop-shadow-[0_1px_5px_rgba(0,0,0,0.98)] ${theme.nameTextClass}`
                }
              >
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
                  className={`mt-0.5 block text-xs font-normal ${quietHonors ? 'text-ds-muted' : 'drop-shadow-[0_1px_4px_rgba(0,0,0,0.98)]'}`}
                  style={quietHonors ? undefined : { color: theme.deltaTint }}
                >
                  {t('rankings.provisional', { count: row.matchesPlayed })}
                </span>
              ) : row.title ? (
                <span className="mt-0.5 block text-xs font-normal">
                  <PlayerTitleBadge title={row.title} tone="dark" />
                </span>
              ) : null}
            </span>
          </span>

          <span className="relative z-20 w-[4.75rem] shrink-0 px-1.5 py-3 text-right sm:w-24 sm:px-4">
            <span className={`block font-bold tabular-nums ${quietHonors ? 'text-ds-text' : 'text-[#f4f4f8] drop-shadow-[0_1px_5px_rgba(0,0,0,0.98)]'}`}>
              {roundRating(row.rating)}
            </span>
            <span
              className={`mt-0.5 block truncate text-[11px] font-medium tabular-nums sm:hidden ${quietHonors ? 'text-ds-muted' : 'text-[#b8b6c4]'}`}
              title={t('rankings.ratedMatches', { count: row.matchesPlayed })}
            >
              {row.matchesPlayed} {t('rankings.matchesPlayed').toLowerCase()}
            </span>
          </span>
          <span
            className={`relative z-20 hidden shrink-0 px-2 py-3 text-right tabular-nums sm:inline-block sm:w-24 sm:px-4 ${quietHonors ? 'text-ds-muted' : 'text-[#b8b6c4] drop-shadow-[0_1px_4px_rgba(0,0,0,0.98)]'}`}
            title={t('rankings.ratedMatches', { count: row.matchesPlayed })}
          >
            {row.matchesPlayed}
          </span>
          <span
            className={`relative z-20 flex w-6 shrink-0 justify-center px-1 py-3 sm:w-9 sm:px-2 ${quietHonors ? 'text-ds-muted' : ''}`}
            style={quietHonors ? undefined : { color: theme.trimAccent }}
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
    return <p className="py-4 text-sm text-[#B6C2D4]">{t('rankings.empty')}</p>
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
        <div className="overflow-hidden rounded-2xl border border-[#2B3D58] bg-[#111C2E] text-[#F8FAFC] shadow-[0_10px_28px_-12px_rgba(2,6,23,0.72)]">
          <table className="block w-full text-sm">
            <thead className="block w-full">
              <tr className="flex w-full items-center border-b border-[#64748B]/45 bg-[#19283D] text-left text-[11px] font-bold uppercase tracking-wider text-[#B6C2D4] sm:text-xs">
                <th className="w-12 shrink-0 whitespace-nowrap px-1.5 py-3 text-center sm:w-16 sm:px-4 sm:text-left">{t('rankings.rank')}</th>
                <th className="min-w-0 flex-1 whitespace-nowrap px-1.5 py-3 sm:px-4">{t('rankings.player')}</th>
                <th className="w-[4.75rem] shrink-0 whitespace-nowrap px-1.5 py-3 text-right sm:w-24 sm:px-4">{t('rankings.rating')}</th>
                <th className="hidden shrink-0 whitespace-nowrap px-2 py-3 text-right sm:block sm:w-24 sm:px-4">
                  {t('rankings.matchesPlayed')}
                </th>
                <th className="w-6 shrink-0 px-1 py-3 sm:w-9 sm:px-2" aria-hidden />
              </tr>
            </thead>
            <tbody className="block w-full">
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
                  ? 'border border-[#64748B]/40 bg-[#0B1422] text-[#8E9FB8]'
                  : 'border border-[#64748B]/65 bg-[#19283D] text-[#F8FAFC]'
                const honor = isInactive ? undefined : honors?.byPlayerId?.[row.id]
                const executionerStage = !isInactive && honors?.executioner && honors.executioner.playerId === row.id ? honors.executioner.stage : undefined
                return (
                  <Fragment key={row.id}>
                    {sectionLabel ? (
                      <tr className="block w-full border-y border-[#64748B]/35 bg-[#19283D]/85">
                        <td
                          className="block w-full px-3 py-2 text-xs font-bold uppercase tracking-wider text-[#B6C2D4] sm:px-4"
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
                      <tr
                        data-scroll-row={row.id}
                        data-members={row.id}
                        className={`block w-full border-b border-[#2B3D58] last:border-0 ${isInactive ? 'opacity-65' : ''}`}
                      >
                        <td className="block w-full p-0">
                          <Link
                            to={leaguePath(`/players/${row.id}`)}
                            className="ds-interactive group flex min-h-14 w-full items-center gap-0 overflow-hidden hover:bg-[#19283D] active:bg-[#263750]/80"
                            aria-label={t('rankings.viewProfile', { name: row.name })}
                          >
                            <span className="flex w-12 shrink-0 justify-center px-1.5 py-3 sm:w-16 sm:justify-start sm:px-4">
                              <span
                                className={`inline-flex size-8 items-center justify-center rounded-xl text-xs font-extrabold tabular-nums ${rankBadge}`}
                              >
                                {row.rank ?? '—'}
                              </span>
                            </span>
                            <span
                              className={`flex min-w-0 flex-1 items-center gap-2 px-1.5 py-3 font-bold sm:gap-2.5 sm:px-4 ${
                                isInactive ? 'text-[#B6C2D4]' : 'text-[#F8FAFC]'
                              }`}
                            >
                              <PlayerAvatar name={row.name} avatarUrl={row.avatarUrl} size="sm" tone="dark" className="shrink-0" />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate group-hover:text-[#34D399] group-hover:underline underline-offset-4">{row.name}</span>
                                {isInactive ? (
                                  <span className="mt-0.5 block text-xs font-medium text-[#8E9FB8]">
                                    {t('rankings.inactive')}
                                  </span>
                                ) : row.provisional ? (
                                  <span className="mt-0.5 block text-xs font-medium leading-snug text-amber-200">
                                    {t('rankings.provisional', { count: row.matchesPlayed })}
                                  </span>
                                ) : row.title ? (
                                  <span className="mt-0.5 block text-xs font-normal">
                                    <PlayerTitleBadge title={row.title} tone="dark" />
                                  </span>
                                ) : null}
                              </span>
                            </span>
                            <span className="w-[4.75rem] shrink-0 px-1.5 py-3 text-right sm:w-24 sm:px-4">
                              <span
                                className={`block text-base font-extrabold tabular-nums ${
                                  isInactive ? 'text-[#8E9FB8]' : 'text-[#34D399]'
                                }`}
                              >
                                {roundRating(row.rating)}
                              </span>
                              <span
                                className={`mt-0.5 block truncate text-[11px] font-medium tabular-nums sm:hidden ${
                                  isInactive ? 'text-[#8E9FB8]' : 'text-[#B6C2D4]'
                                }`}
                                title={t('rankings.ratedMatches', { count: row.matchesPlayed })}
                              >
                                {row.matchesPlayed} {t('rankings.matchesPlayed').toLowerCase()}
                              </span>
                            </span>
                            <span
                              className={`hidden shrink-0 px-2 py-3 text-right text-xs font-semibold tabular-nums sm:inline-block sm:w-24 sm:px-4 sm:text-sm ${
                                isInactive ? 'text-[#8E9FB8]' : 'text-[#B6C2D4]'
                              }`}
                              title={t('rankings.ratedMatches', { count: row.matchesPlayed })}
                            >
                              {row.matchesPlayed}
                            </span>
                            <span
                              className={`flex w-6 shrink-0 justify-center px-1 py-3 sm:w-9 sm:px-2 ${
                                isInactive ? 'text-[#64748B]' : 'text-[#B6C2D4] group-hover:text-[#34D399]'
                              }`}
                              aria-hidden
                            >
                              <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.25}>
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
