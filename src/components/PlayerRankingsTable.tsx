import { Fragment, useRef, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PlayerTitleBadge } from './PlayerTitleBadge'
import { PlayerAvatar } from './PlayerAvatar'
import {
  ExclusiveHairlineFrame,
  ExclusiveHonorTags,
  ExclusiveRankMedallion,
  ExclusiveShaderBackdrop,
} from './ExclusiveHonorFx'
import { roundRating } from '../lib/ratings'
import {
  getExclusiveHonorTheme,
  type PlayerHonorEntry,
  type RankingHonors,
} from '../lib/rankingHonors'
import type { PlayerRankingRow } from '../types'
import { useLeague } from '../context/LeagueContext'

interface PlayerRankingsTableProps {
  rows: PlayerRankingRow[]
  honors?: RankingHonors
}

function getPodiumStyles(rank: number | null) {
  if (rank === 1) {
    return {
      row: 'bg-yellow-50 ring-2 ring-inset ring-yellow-300',
      rankBadge: 'bg-yellow-300 text-yellow-900',
    }
  }
  if (rank === 2) {
    return {
      row: 'bg-slate-100 ring-2 ring-inset ring-slate-300',
      rankBadge: 'bg-slate-300 text-slate-800',
    }
  }
  if (rank === 3) {
    return {
      row: 'bg-amber-50 ring-2 ring-inset ring-amber-300',
      rankBadge: 'bg-amber-500 text-white',
    }
  }
  return {
    row: '',
    rankBadge: 'bg-green-100 text-green-800',
  }
}

function ExclusiveTableRow({
  row,
  to,
  entry,
}: {
  row: PlayerRankingRow
  to: string
  entry: PlayerHonorEntry
}) {
  const { t } = useTranslation()
  const rowRef = useRef<HTMLAnchorElement>(null)
  const anchorRef = useRef<HTMLSpanElement>(null)
  const theme = getExclusiveHonorTheme(entry)
  const isSupreme = theme.frameLevel === 'supreme'
  const isQuiet = theme.frameLevel === 'quiet'

  return (
    <tr className="border-b border-black/80 last:border-0">
      <td className="p-0" colSpan={5}>
        <Link
          ref={rowRef}
          to={to}
          data-podium-honor={entry.podium?.kind}
          data-streak-honor={entry.streak?.stage}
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
          <ExclusiveShaderBackdrop entry={entry} rowRef={rowRef} anchorRef={anchorRef} />
          <ExclusiveHairlineFrame theme={theme} />

          <span ref={anchorRef} className={`relative z-20 px-3.5 ${theme.padYClass}`}>
            <ExclusiveRankMedallion rank={row.rank} entry={entry} />
          </span>

          <PlayerAvatar name={row.name} avatarUrl={row.avatarUrl} size="md" tone="dark" className="relative z-20" />

          <span className={`relative z-20 min-w-0 flex-1 px-3 font-semibold sm:px-4 ${theme.padYClass}`}>
            <span className="flex flex-wrap items-center gap-1.5">
              <span className={`drop-shadow-[0_1px_5px_rgba(0,0,0,0.98)] ${theme.nameTextClass}`}>
                {row.name}
              </span>
              <ExclusiveHonorTags entry={entry} />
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
                <PlayerTitleBadge title={row.title} />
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
    return <p className="text-sm text-gray-500">{t('rankings.empty')}</p>
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-green-200 bg-white shadow-sm">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b border-green-100 bg-green-50 text-left text-xs font-semibold uppercase tracking-wide text-green-800">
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
          {rows.map((row, index) => {
            const isInactive = row.status === 'inactive'
            const isUnranked = isInactive || row.provisional
            const previous = rows[index - 1]
            const sectionLabel =
              isInactive && previous?.status !== 'inactive'
                ? t('rankings.inactiveSection')
                : !isInactive &&
                    row.provisional &&
                    !(previous?.status === 'active' && previous.provisional)
                  ? t('rankings.provisionalSection')
                  : null
            const podium = isUnranked
              ? { row: 'bg-gray-50/80', rankBadge: 'bg-gray-200 text-gray-500' }
              : getPodiumStyles(row.rank)
            const honor = isInactive ? undefined : honors?.byPlayerId[row.id]
            return (
              <Fragment key={row.id}>
                {sectionLabel ? (
                  <tr className="border-y border-green-100 bg-green-50/70">
                    <td
                      colSpan={5}
                      className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-green-800"
                    >
                      {sectionLabel}
                    </td>
                  </tr>
                ) : null}
                {honor ? (
                  <ExclusiveTableRow
                    row={row}
                    to={leaguePath(`/players/${row.id}`)}
                    entry={honor}
                  />
                ) : (
                  <tr
                    className={`border-b border-green-50 last:border-0 ${podium.row} ${
                      isInactive ? 'opacity-60' : ''
                    }`}
                  >
                    <td className="p-0" colSpan={5}>
                      <Link
                        to={leaguePath(`/players/${row.id}`)}
                        className={`flex min-h-12 items-center gap-0 ${
                          isInactive ? 'active:bg-gray-100/80' : 'active:bg-green-50/80'
                        }`}
                        aria-label={t('rankings.viewProfile', { name: row.name })}
                      >
                        <span className="px-4 py-3">
                          <span
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${podium.rankBadge}`}
                          >
                            {row.rank ?? '—'}
                          </span>
                        </span>
                        <span
                          className={`flex min-w-0 flex-1 items-center gap-2.5 px-4 py-3 font-semibold ${
                            isInactive ? 'text-gray-500' : 'text-green-800'
                          }`}
                        >
                          <PlayerAvatar name={row.name} avatarUrl={row.avatarUrl} size="sm" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate">{row.name}</span>
                            {isInactive ? (
                              <span className="mt-0.5 block text-xs font-normal text-gray-400">
                                {t('rankings.inactive')}
                              </span>
                            ) : row.provisional ? (
                              <span className="mt-0.5 block text-xs font-normal text-amber-700">
                                {t('rankings.provisional', { count: row.matchesPlayed })}
                              </span>
                            ) : row.title ? (
                              <span className="mt-0.5 block text-xs font-normal">
                                <PlayerTitleBadge title={row.title} />
                              </span>
                            ) : null}
                          </span>
                        </span>
                        <span
                          className={`w-16 shrink-0 px-2 py-3 text-right font-bold sm:w-20 sm:px-4 ${
                            isInactive ? 'text-gray-500' : 'text-green-800'
                          }`}
                        >
                          {roundRating(row.rating)}
                        </span>
                        <span
                          className={`w-14 shrink-0 px-2 py-3 text-right sm:w-20 sm:px-4 ${
                            isInactive ? 'text-gray-400' : 'text-gray-600'
                          }`}
                          title={t('rankings.ratedMatches', { count: row.matchesPlayed })}
                        >
                          {row.matchesPlayed}
                        </span>
                        <span
                          className={`shrink-0 px-3 py-3 ${
                            isInactive ? 'text-gray-400' : 'text-green-600'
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
  )
}
