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
import { ExclusiveHonorTags } from './ExclusiveHonorFx'
import { PlayerAvatar } from './PlayerAvatar'
import { HolidayAvatarAccessory } from '../features/holiday-theme'
import { useLeagueHolidayTheme } from '../features/holiday-theme/LeagueHolidayThemeContext'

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
  const { quietHonors } = useLeagueHolidayTheme()
  const rate = stats.played ? Math.round(stats.wins * 100 / stats.played) + '%' : '—'
  const honorEntry = honors?.byPlayerId[player.id]
  const executioner = honors?.executioner?.playerId === player.id ? honors.executioner : undefined
  const executionerStage = executioner?.stage
  const sideHonor = honors ? resolveSideHonor([player.id], honors) : null
  const portrait = sideHonor?.portraits[0] ?? null
  const fireStage = sideHonor?.fireStage || null
  const hasHonor = Boolean(portrait || fireStage)
  const showHonorBackdrop = !quietHonors && hasHonor
  const hasEntryVisual = Boolean(
    honorEntry && (honorEntry.podium || honorEntry.giantSlayer || honorEntry.frostbite || visibleBettingHonor(honorEntry) || honorEntry.streak),
  )
  const honorTheme = !showHonorBackdrop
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
    <section aria-live="polite" className="ds-card-surface ds-hex-frame overflow-hidden rounded-2xl border border-ds-border-elevated/80 bg-ds-surface">
      <div
        data-holiday-recap-banner={showHonorBackdrop ? undefined : ''}
        data-recap-honor={showHonorBackdrop ? 'true' : undefined}
        className={`relative isolate flex items-center justify-between gap-2 overflow-hidden px-3.5 py-3 ${
          showHonorBackdrop ? 'bg-[#090b10]' : 'ds-hex-recap-banner'
        }`}
        style={bannerStyle}
      >
        {showHonorBackdrop ? (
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
          <svg aria-hidden="true" viewBox="0 0 220 100" className="pointer-events-none absolute -right-5 -z-10 w-56 -rotate-12 text-ds-gold/15" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M1 1H219V99H1Z M75 1V99 M145 1V99 M1 50H75 M145 50H219" />
            <path d="M110 0V100" strokeWidth="3.5" />
          </svg>
        )}
        <Link to={leaguePath('/players/' + player.id)} className="ds-interactive relative z-20 flex min-h-11 min-w-0 items-center gap-2.5 rounded-md hover:text-ds-gold-bright">
          <span className="relative shrink-0">
            <PlayerAvatar
              size="md"
              name={player.name}
              avatarUrl={avatarUrl}
              className={quietHonors ? '' : 'ring-2 ring-ds-gold/85 shadow-[0_0_12px_rgba(200,170,110,0.45)]'}
            />
            <HolidayAvatarAccessory size="md" />
          </span>
          <span className="min-w-0">
            <span className="flex items-center gap-1.5">
              <h2 className={`min-w-0 wrap-anywhere font-[var(--font-display)] text-lg leading-tight font-bold tracking-wide ${
                quietHonors
                  ? 'text-ds-text'
                  : showHonorBackdrop
                    ? 'text-white drop-shadow-[0_1px_5px_rgba(0,0,0,0.98)]'
                    : 'text-ds-gold-bright drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]'
              }`}>{player.name}</h2>
              <span aria-hidden="true" className={`text-lg ${
                quietHonors
                  ? 'text-ds-muted'
                  : showHonorBackdrop
                    ? 'text-slate-200 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]'
                    : 'text-ds-gold'
              }`}>›</span>
            </span>
            {quietHonors && (honorEntry || executionerStage) ? (
              <span className="mt-1 flex flex-wrap items-center gap-1">
                <ExclusiveHonorTags
                  entry={honorEntry ?? { podium: null, streak: null }}
                  executionerStage={executionerStage}
                  executionerCount={executioner?.count}
                />
              </span>
            ) : null}
          </span>
        </Link>
        <Link to={leaguePath('/standings')} className="ds-interactive relative z-20 flex min-h-11 shrink-0 items-center rounded-md">
          <span data-holiday-recap-rank="" className="flex items-center gap-1.5 rounded-md border border-ds-gold/75 bg-gradient-to-b from-[#251f15] via-[#131722] to-[#0a0f1a] px-3 py-1.5 font-[var(--font-display)] text-xs font-bold tracking-wider uppercase text-ds-gold-bright shadow-[0_6px_14px_-4px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(240,230,210,0.3)] hover:border-ds-gold-bright">
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round" className="text-ds-gold">
              <path d="M6 3h12v6a6 6 0 0 1-12 0z M6 5H2v2a5 5 0 0 0 5 5 M18 5h4v2a5 5 0 0 1-5 5 M12 15v5 M7 21h10" />
            </svg>
            {t(teamRank ? 'feed.teamRank' : 'feed.rank')} {rank ? '#' + rank : '—'}
            <span aria-hidden="true" className="text-ds-gold">›</span>
          </span>
        </Link>
      </div>
      <p className="sr-only">
        {t('feed.progress', personal)} · {t('feed.rate', { rate })} · {t('feed.record', stats)}
      </p>
      <div aria-hidden="true" className="grid grid-cols-3 gap-2 p-3 text-center tabular-nums">
        <div className="ds-hex-stat-tile flex flex-col items-center justify-center gap-1 px-1.5 py-2.5">
          <span className="relative grid size-11 place-items-center font-[var(--font-display)] text-sm font-bold text-ds-text">
            <svg aria-hidden="true" viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="3">
              <circle cx="20" cy="20" r="18" stroke="rgba(200,170,110,0.2)" />
              <circle cx="20" cy="20" r="18" stroke="var(--color-ds-accent)" pathLength="100" strokeDasharray={personal.percent + ' 100'} />
            </svg>
            {personal.done}/{personal.total}
          </span>
          <span className="font-[var(--font-display)] text-[10px] font-bold tracking-wider uppercase text-ds-gold/90">{t('ux.played')}</span>
        </div>
        <div className="ds-hex-stat-tile flex flex-col items-center justify-center gap-1 px-1.5 py-2.5">
          <span className="grid h-11 place-items-center font-[var(--font-display)] text-2xl font-bold text-ds-gold-bright drop-shadow-[0_0_8px_rgba(200,170,110,0.3)]">{rate}</span>
          <span className="font-[var(--font-display)] text-[10px] font-bold tracking-wider uppercase text-ds-gold/90">{t('feed.winRate')}</span>
        </div>
        <div className="ds-hex-stat-tile flex flex-col justify-center gap-1.5 px-2 py-2.5 sm:px-4">
          <div className="flex justify-center gap-1.5 font-[var(--font-display)] text-xl font-bold leading-none">
            <span className="text-ds-accent-soft">{stats.wins}</span>
            <span aria-hidden="true" className="text-ds-gold/50">–</span>
            <span className="text-rose-300">{stats.losses}</span>
          </div>
          <RecordBar stats={stats} />
          <span className="font-[var(--font-display)] text-[10px] font-bold tracking-wider uppercase text-ds-gold/90">{t('feed.winLoss')}</span>
        </div>
      </div>
    </section>
  )
}
