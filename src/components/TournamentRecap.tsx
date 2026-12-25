import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { resolveSideHonor } from '../hooks/useMatchPlayerMeta'
import type { progress } from '../lib/matchFeed'
import type { buildPersonalTournament } from '../lib/personalTournament'
import {
  getExecutionerTheme,
  getExclusiveHonorTheme,
  visibleBettingHonor,
  type RankingHonors,
} from '../lib/rankingHonors'
import { HonorAnimation } from './HonorAnimation'
import { PlayerAvatar } from './PlayerAvatar'
import { HolidayAvatarAccessory } from '../features/holiday-theme'

type RecordStats = Pick<ReturnType<typeof buildPersonalTournament>, 'wins' | 'losses' | 'played'>

export function RecordBar({ stats }: { stats: RecordStats }) {
  return (
    <div aria-hidden="true" className="flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-[#2B3D58]">
      {stats.wins > 0 && <span className="bg-ds-accent" style={{ flex: stats.wins }} />}
      {stats.losses > 0 && <span className="bg-rose-400" style={{ flex: stats.losses }} />}
    </div>
  )
}

interface RecapProps {
  player: { id: string; name: string }
  avatarUrl?: string | null
  honors?: RankingHonors
  rank?: number | null
  teamRank: boolean
  stats: RecordStats
  personal: ReturnType<typeof progress>
}

export function TournamentRecap({ player, avatarUrl, honors, rank, teamRank, stats, personal }: RecapProps) {
  const { t } = useTranslation()
  const { leaguePath } = useLeague()
  const rate = stats.played ? Math.round(stats.wins * 100 / stats.played) + '%' : '—'
  const honorEntry = honors?.byPlayerId[player.id]
  const executionerStage = honors?.executioner?.playerId === player.id ? honors.executioner.stage : undefined
  const sideHonor = honors ? resolveSideHonor([player.id], honors) : null
  const portrait = sideHonor?.portraits[0] ?? null
  const fireStage = sideHonor?.fireStage || null
  const hasHonor = Boolean(portrait || fireStage)
  const hasEntryVisual = Boolean(
    honorEntry && (honorEntry.podium || honorEntry.giantSlayer || honorEntry.frostbite || visibleBettingHonor(honorEntry) || honorEntry.streak),
  )
  const honorTheme = !hasHonor
    ? null
    : !hasEntryVisual && executionerStage
      ? getExecutionerTheme(executionerStage)
      : honorEntry
        ? getExclusiveHonorTheme(honorEntry)
        : null
  const bannerStyle: CSSProperties | undefined = honorTheme
    ? {
        backgroundColor: '#090b10',
        backgroundImage: honorTheme.fallbackBg,
      }
    : undefined

  return (
    <section aria-live="polite" className="overflow-hidden rounded-2xl border border-[#30455C] bg-[#111C2E]">
      <div
        data-holiday-recap-banner={hasHonor ? undefined : ''}
        data-recap-honor={hasHonor ? 'true' : undefined}
        className={`relative isolate flex items-center justify-between gap-2 overflow-hidden px-3 py-2.5 ${
          hasHonor ? 'bg-[#090b10]' : 'bg-linear-to-r from-[#142639] to-[#11433F]'
        }`}
        style={bannerStyle}
      >
        {hasHonor ? (
          <>
            {portrait ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 right-16 overflow-hidden"
                style={{
                  maskImage: 'linear-gradient(90deg, black 0%, black 84%, transparent 100%)',
                  WebkitMaskImage: 'linear-gradient(90deg, black 0%, black 84%, transparent 100%)',
                }}
              >
                <HonorAnimation portrait={portrait} variant="row" />
              </div>
            ) : null}
            {fireStage ? (
              <HonorAnimation fire={fireStage} overPortrait={Boolean(portrait)} variant="row" />
            ) : null}
            {honorTheme ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-px"
                style={{
                  background: `linear-gradient(90deg, ${honorTheme.trimColor}44, ${honorTheme.trimColor}cc 35%, ${honorTheme.trimAccent}99 55%, ${honorTheme.trimColor}44)`,
                }}
              />
            ) : null}
          </>
        ) : (
          <svg aria-hidden="true" viewBox="0 0 220 100" className="pointer-events-none absolute -right-5 -z-10 w-56 -rotate-12 text-amber-200/15" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M1 1H219V99H1Z M75 1V99 M145 1V99 M1 50H75 M145 50H219" />
            <path d="M110 0V100" strokeWidth="4" />
          </svg>
        )}
        <Link to={leaguePath('/players/' + player.id)} className="ds-interactive relative z-20 flex min-h-11 min-w-0 items-center gap-2.5 rounded-lg hover:text-ds-accent-soft">
          <span className="relative shrink-0">
            <PlayerAvatar size="md" name={player.name} avatarUrl={avatarUrl} className="outline outline-offset-2 outline-ds-accent/70" />
            <HolidayAvatarAccessory size="md" />
          </span>
          <h2 className={`min-w-0 wrap-anywhere text-base leading-tight font-bold ${hasHonor ? 'text-white drop-shadow-[0_1px_5px_rgba(0,0,0,0.98)]' : ''}`}>{player.name}</h2>
          <span aria-hidden="true" className={`text-lg ${hasHonor ? 'text-slate-200 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]' : 'text-slate-300'}`}>›</span>
        </Link>
        <Link to={leaguePath('/standings')} className="ds-interactive relative z-20 flex min-h-11 shrink-0 items-center rounded-lg">
          <span data-holiday-recap-rank="" className="flex items-center gap-1.5 rounded-full border border-emerald-300/30 bg-[#09242B]/90 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-[#14453F]">
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
              <path d="M6 3h12v6a6 6 0 0 1-12 0z M6 5H2v2a5 5 0 0 0 5 5 M18 5h4v2a5 5 0 0 1-5 5 M12 15v5 M7 21h10" />
            </svg>
            {t(teamRank ? 'feed.teamRank' : 'feed.rank')} {rank ? '#' + rank : '—'}
            <span aria-hidden="true">›</span>
          </span>
        </Link>
      </div>
      <p className="sr-only">
        {t('feed.progress', personal)} · {t('feed.rate', { rate })} · {t('feed.record', stats)}
      </p>
      <div aria-hidden="true" className="grid grid-cols-[1.1fr_1fr_1fr] items-stretch divide-x divide-[#304158] py-3 text-center tabular-nums">
        <div className="flex flex-col items-center gap-1">
          <span className="relative grid size-12 place-items-center text-sm font-bold">
            <svg aria-hidden="true" viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="3">
              <circle cx="20" cy="20" r="18" stroke="var(--color-ds-border-subtle)" />
              <circle cx="20" cy="20" r="18" stroke="var(--color-ds-accent)" pathLength="100" strokeDasharray={personal.percent + ' 100'} />
            </svg>
            {personal.done}/{personal.total}
          </span>
          <span className="text-xs text-[#B6C2D4]">{t('ux.played')}</span>
        </div>
        <div>
          <span className="mb-1 grid h-12 place-items-center text-xl font-bold">{rate}</span>
          <span className="block text-xs text-[#B6C2D4]">{t('feed.winRate')}</span>
        </div>
        <div className="flex flex-col justify-end px-2 sm:px-6">
          <div className="mb-1.5 flex justify-center gap-2 text-xl font-bold">
            <span className="text-emerald-300">{stats.wins}</span>
            <span aria-hidden="true" className="text-slate-500">–</span>
            <span className="text-rose-300">{stats.losses}</span>
          </div>
          <RecordBar stats={stats} />
          <span className="mt-1 block text-xs text-[#B6C2D4]">{t('feed.winLoss')}</span>
        </div>
      </div>
    </section>
  )
}
