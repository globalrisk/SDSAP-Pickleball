import { RankedStreak } from './RankedStreak'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CLIMB_SCORING, CONVERGENCE_SCORING, division, hasRank, PLACEMENTS, type Ranked } from '../lib/ranked'
import {
  getExclusiveHonorTheme,
  visibleBettingHonor,
  type HonorStage,
  type PlayerHonorEntry,
} from '../lib/rankingHonors'
import { usePlayerRankings } from '../hooks/usePlayerRankings'
import { useRankingHonors } from '../hooks/useRankingHonors'
import type { PlayerTitle } from '../types'
import { ExecutionerBackdrop } from './ExecutionerBackdrop'
import { PlayerAvatar } from './PlayerAvatar'
import { PlayerTitleBadge } from './PlayerTitleBadge'
import { finishes, RankedBadge } from './RankCrest'
import { RankedFinish } from './Ranked'
import {
  ExclusiveHairlineFrame,
  ExclusiveHonorTags,
  ExclusiveShaderBackdrop,
} from './ExclusiveHonorFx'

interface PlayerProfileHeroProps {
  playerId?: string
  name: string
  avatarUrl?: string | null
  subtitle: string
  title?: PlayerTitle | null
  ranked?: Ranked
  rank?: number | null
  executionerStage?: HonorStage
  executionerCount?: number
  personalId?: string
  showRankedProgress?: boolean
  extraActions?: ReactNode
  honorOverride?: PlayerHonorEntry
}

function avatarRingClass(honor?: PlayerHonorEntry): string {
  if (!honor) return 'ring-2 ring-white/20'
  if (honor.podium?.kind === 'top1') {
    return 'ring-2 ring-amber-200 shadow-[0_0_22px_rgba(234,179,8,0.72)]'
  }
  if (honor.podium?.kind === 'top2') {
    return 'ring-2 ring-[#ffc0aa] shadow-[0_0_18px_rgba(180,63,50,0.58)]'
  }
  if (honor.podium?.kind === 'top3') {
    return 'ring-2 ring-[#9fc5e0] shadow-[0_0_14px_rgba(132,174,204,0.45)]'
  }
  if (honor.giantSlayer) {
    return honor.giantSlayer.stage >= 4
      ? 'ring-2 ring-red-300/90 shadow-[0_0_20px_rgba(220,38,38,0.65)]'
      : 'ring-2 ring-slate-300/80 shadow-[0_0_16px_rgba(185,28,28,0.45)]'
  }
  if (honor.frostbite) {
    return honor.frostbite.stage >= 4
      ? 'ring-2 ring-sky-200/95 shadow-[0_0_22px_rgba(56,189,248,0.72)]'
      : 'ring-2 ring-sky-300/85 shadow-[0_0_16px_rgba(14,165,233,0.52)]'
  }
  if (honor.betting) {
    return honor.betting.stage >= 3
      ? 'ring-2 ring-yellow-300 shadow-[0_0_20px_rgba(16,185,129,0.72)]'
      : 'ring-2 ring-emerald-300 shadow-[0_0_16px_rgba(16,185,129,0.55)]'
  }
  if (honor.streak) {
    return 'ring-2 ring-orange-400 shadow-[0_0_18px_rgba(234,88,12,0.65)]'
  }
  return 'ring-2 ring-white/20'
}

function heroBorderClass(honor?: PlayerHonorEntry): string {
  if (!honor) return 'border-slate-700/80 shadow-lg shadow-black/40'
  if (honor.podium?.kind === 'top1') {
    return 'border-amber-300/60 shadow-[0_16px_42px_rgba(113,63,18,0.42)]'
  }
  if (honor.podium?.kind === 'top2') {
    return 'border-[#d86e58]/55 shadow-[0_14px_34px_rgba(0,0,0,0.58)]'
  }
  if (honor.podium?.kind === 'top3') {
    return 'border-[#84aecc]/45 shadow-[0_12px_30px_rgba(0,0,0,0.52)]'
  }
  if (honor.giantSlayer) {
    return honor.giantSlayer.stage >= 4
      ? 'border-red-400/55 shadow-[0_16px_42px_rgba(127,29,29,0.42)]'
      : 'border-slate-400/45 shadow-[0_14px_34px_rgba(0,0,0,0.62)]'
  }
  if (honor.frostbite) {
    return honor.frostbite.stage >= 4
      ? 'border-sky-300/60 shadow-[0_16px_42px_rgba(2,132,199,0.38)]'
      : 'border-sky-400/50 shadow-[0_14px_34px_rgba(2,132,199,0.24)]'
  }
  if (honor.betting) {
    return honor.betting.stage >= 3
      ? 'border-yellow-300/55 shadow-[0_14px_36px_rgba(6,78,59,0.48)]'
      : 'border-emerald-400/45 shadow-[0_12px_30px_rgba(6,78,59,0.36)]'
  }
  if (honor.streak) {
    return 'border-orange-400/55 shadow-[0_14px_34px_rgba(124,45,18,0.40)]'
  }
  return 'border-slate-700/80 shadow-lg shadow-black/40'
}

function useCopy() {
  const { i18n } = useTranslation()
  return (en: string, vi: string) => i18n.language.startsWith('vi') ? vi : en
}

function ProgressInfo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="inline-block">
      <summary aria-label={label} className="flex size-8 cursor-pointer list-none items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-white [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="rounded-full border border-white/70 px-1.5 text-xs">i</span>
      </summary>
      <div className="absolute inset-x-0 bottom-full z-30 mb-2 rounded-lg border border-slate-600 bg-slate-950 p-3 text-sm text-slate-100 shadow-lg">{children}</div>
    </details>
  )
}

function PlacementProgress({ ranked }: { ranked: Ranked }) {
  const { i18n } = useTranslation()
  const copy = useCopy()
  const placements = ranked.placements ?? []
  const played = placements.length
  const wins = placements.filter((result) => result === 'W').length
  const ended = ranked.periods?.at(-1)?.ended_at
  return (
    <div className="relative">
      <div className="flex items-center justify-between gap-2 text-sm font-semibold">
        <div className="flex items-center">
          <span>{copy('Placement', 'Phân hạng')} {played}/{PLACEMENTS}</span>
          <ProgressInfo label={copy('About placements', 'Thông tin phân hạng')}>
            {ended
              ? copy('Season ended before placement.', 'Mùa giải đã kết thúc trước khi phân hạng.')
              : copy('Your rank unlocks after five rated matches.', 'Hạng được công bố sau 5 trận tính điểm.')}
            {ranked.previousRank != null && <p className="mt-1">{copy('Last season', 'Mùa trước')} · {division(ranked.previousRank, i18n.language).label}</p>}
          </ProgressInfo>
        </div>
        <span className="tabular-nums">{wins} {copy('W', 'thắng')} · {played - wins} {copy('L', 'thua')}</span>
      </div>
      <ol aria-hidden="true" className="mt-1 grid grid-cols-5 gap-1.5">
        {Array.from({ length: PLACEMENTS }, (_, i) => {
          const result = placements[i]
          return <li key={i} className={'h-1.5 rounded-full ' + (result === 'W' ? 'bg-emerald-300' : result === 'L' ? 'bg-rose-300' : 'bg-white/25')} />
        })}
      </ol>
    </div>
  )
}

function RatedProgress({ ranked, accentColor }: { ranked: Ranked; accentColor?: string }) {
  const { i18n } = useTranslation()
  const copy = useCopy()
  const live = division(ranked.rp, i18n.language)
  const ended = ranked.periods?.at(-1)?.ended_at
  const next = division(live.next, i18n.language)
  const target = next.label === live.label ? live.next + ' RP' : next.label
  const progress = live.span + live.rp - live.next
  const [rim, , stone] = finishes[live.index]!
  return (
    <div className={ranked.finish?.reveal ? 'rank-rise' : undefined}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm font-semibold">
        <strong className="text-lg tabular-nums" style={{ color: rim }}>{live.rp} RP</strong>
        {!ended && <div className="flex items-center">
          <span>{live.next - live.rp} RP → {target}</span>
          <ProgressInfo label={copy('About rank points', 'Thông tin điểm xếp hạng')}>
            {copy('RP and rank tier update after each rated match.', 'Điểm RP và bậc hạng cập nhật sau mỗi trận tính điểm.')}
          </ProgressInfo>
        </div>}
      </div>
      {!ended && <div role="progressbar" aria-label={target} aria-valuemin={0} aria-valuemax={live.span} aria-valuenow={progress}
        className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/20">
        <div className={'h-full origin-left rounded-full ' + (ranked.finish?.reveal ? 'profile-rp-fill' : '')}
          style={{ width: `${(progress / live.span) * 100}%`, background: `linear-gradient(90deg, ${accentColor ?? stone}, ${rim})` }} />
      </div>}
    </div>
  )
}

function ProfileRankStats({ ranked, personalId }: { ranked: Ranked; personalId?: string }) {
  const { i18n } = useTranslation()
  const copy = useCopy()
  const season = ranked.periods?.at(-1)
  const ended = season?.ended_at
  const score = (value?: number) => value == null ? '—' : division(value, i18n.language).label + ' · ' + value + ' RP'
  return <div className="mb-5">
    <dl className="flex flex-wrap gap-x-5 gap-y-2 rounded-xl border border-slate-700/70 bg-[#0b111e] px-4 py-3 text-xs sm:text-sm">
      {hasRank(ranked) && <div><dt className="text-slate-400">{copy('Season peak', 'Đỉnh mùa')}</dt><dd className="font-semibold">{score(ranked.peak)}</dd></div>}
      <div><dt className="text-slate-400">{copy('Personal best', 'Kỷ lục cá nhân')}</dt><dd className="font-semibold">{score(ranked.best)}</dd></div>
      {hasRank(ranked) && !ended && season?.scoring_version === CLIMB_SCORING && ranked.climbBoost && <div>
        <dt className="text-slate-400">{copy('RP boost', 'Tăng tốc RP')}</dt>
        <dd className="font-semibold text-emerald-300">{copy('Climb boost active', 'Đang tăng tốc leo hạng')}</dd>
      </div>}
      {hasRank(ranked) && !ended && season?.scoring_version !== CONVERGENCE_SCORING && season?.scoring_version !== CLIMB_SCORING && <div>
        <dt className="text-slate-400">{copy('RP bonus', 'Thưởng RP')}</dt>
        <dd className="font-semibold">{ranked.wins < 10 ? `${ranked.wins}/10 · +10 RP ${copy('per win', 'mỗi trận thắng')}` : '1.5× RP'}</dd>
      </div>}
    </dl>
    {hasRank(ranked) && personalId && !ended && <RankedFinish Badge={RankedBadge} s={ranked} player={personalId} />}
  </div>
}

function PlayerProfileHeroContent({
  name,
  avatarUrl,
  subtitle,
  title,
  ranked,
  rank,
  personalId,
  executionerStage,
  executionerCount,
  showRankedProgress = true,
  extraActions,
  honor,
}: Omit<PlayerProfileHeroProps, 'playerId' | 'honorOverride'> & { honor?: PlayerHonorEntry }) {
  const { t, i18n } = useTranslation()
  const copy = useCopy()
  const [executionerSelected, setExecutionerSelected] = useState(false)
  const showExecutioner = executionerStage && (executionerSelected || !honor)
  const betting = visibleBettingHonor(honor)
  const theme = honor ? getExclusiveHonorTheme(honor) : null
  const live = ranked && hasRank(ranked) ? division(ranked.rp, i18n.language) : null
  const tierColor = live ? finishes[live.index]![0] : undefined
  const progress = showRankedProgress ? ranked : undefined
  const stageSuffix = executionerStage && executionerStage > 1 ? ' ' + ['I', 'II', 'III', 'IV', 'V'][executionerStage - 1] : ''
  const executionerLabel = `${t('matchHonors.executioner.title')}${stageSuffix}`
  const executionerDetail = executionerCount != null ? t('matchHonors.executioner.detail', { count: executionerCount }) : undefined

  return <>
    <section
      data-profile-hero="true"
      data-podium-honor={honor?.podium?.kind}
      data-giant-slayer-honor={honor?.giantSlayer?.stage}
      data-frostbite-honor={honor?.frostbite?.stage}
      data-streak-honor={honor?.streak?.stage}
      data-betting-honor={betting?.stage}
      data-executioner-honor={executionerStage}
      className={`relative isolate mb-3 flex flex-col justify-between gap-6 overflow-hidden rounded-2xl border bg-[#0b111e] p-4 text-slate-100 sm:p-6 ${progress && (honor || executionerStage) ? 'min-h-[min(346px,calc(100vw-32px))]' : ''} ${showExecutioner ? 'border-violet-400/55' : heroBorderClass(honor)}`}
      style={theme ? ({
        backgroundImage: theme.fallbackBg,
        '--gleam-dur': theme.gleamDur,
      } as CSSProperties) : undefined}
    >
      {showExecutioner && executionerStage
        ? <ExecutionerBackdrop stage={executionerStage} fire={honor?.streak?.stage} variant="hero" />
        : honor && <ExclusiveShaderBackdrop entry={honor} variant="hero" />}
      {(honor || executionerStage) && <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,#02091099,transparent_68%),linear-gradient(transparent_59%,#040911b5_90%)]" />}
      {honor && theme && !showExecutioner && <ExclusiveHairlineFrame theme={theme} />}

      <div className="relative z-20">
        <div className="flex items-center gap-3">
          <PlayerAvatar name={name} avatarUrl={avatarUrl} size="lg" tone="dark" className={avatarRingClass(honor)} />
          <div className="min-w-0">
            <h1 tabIndex={-1} className="flex items-center gap-2 text-xl font-black tracking-tight text-white drop-shadow-lg sm:text-2xl"><span className="min-w-0 break-words">{name}</span><RankedStreak ranked={ranked} /></h1>
            {title && <PlayerTitleBadge title={title} tone="dark" />}
          </div>
        </div>
        {ranked && live ? (
          <div className={'mt-4 flex w-fit items-center gap-2 ' + (ranked.finish?.reveal ? 'rank-rise' : '')}>
            <RankedBadge className="w-12 shrink-0 drop-shadow-xl sm:w-14" score={ranked.rp} />
            <div className="font-bold drop-shadow-lg">
              <p style={{ color: tierColor }}>{live.label}</p>
              {rank != null && <p className="text-xs">{copy('Rank', 'Hạng')} #{rank}</p>}
            </div>
          </div>
        ) : (
          <p className="mt-3 text-sm font-semibold text-emerald-200 drop-shadow-lg">{ranked ? copy('Unranked', 'Chưa xếp hạng') : subtitle}</p>
        )}
        {extraActions && <div className="mt-2">{extraActions}</div>}
      </div>

      {(honor || executionerStage || progress) && <div className="relative z-20">
        {(honor || executionerStage) && <div className="flex flex-wrap items-start gap-1.5">
          {honor && <ExclusiveHonorTags entry={honor} />}
          {executionerStage && (honor ? (
            <button type="button" aria-pressed={Boolean(showExecutioner)} title={copy('Switch honor animation', 'Đổi hiệu ứng danh hiệu')} onClick={() => setExecutionerSelected((selected) => !selected)}
              className="inline-flex max-w-full flex-col items-start gap-0.5 rounded-[4px] border border-violet-400/75 bg-violet-950/90 px-2 py-1 text-left text-violet-100 focus-visible:ring-2 focus-visible:ring-white aria-pressed:bg-violet-800">
              <span className="font-serif-crest text-[11px] font-bold leading-tight tracking-[0.09em] uppercase">{executionerLabel}</span>
              {executionerDetail ? <span className="font-sans text-[11px] font-normal leading-snug text-slate-200/90">{executionerDetail}</span> : null}
            </button>
          ) : (
            <span className="inline-flex max-w-full flex-col items-start gap-0.5 rounded-[4px] border border-violet-400/75 bg-violet-950/90 px-2 py-1 text-left text-violet-100">
              <span className="font-serif-crest text-[11px] font-bold leading-tight tracking-[0.09em] uppercase">{executionerLabel}</span>
              {executionerDetail ? <span className="font-sans text-[11px] font-normal leading-snug text-slate-200/90">{executionerDetail}</span> : null}
            </span>
          ))}
        </div>}
        {progress && <div className="mt-3">
          {hasRank(progress)
            ? <RatedProgress ranked={progress} accentColor={showExecutioner ? '#b374ea' : theme?.trimColor} />
            : <PlacementProgress ranked={progress} />}
        </div>}
      </div>}
    </section>
    {progress && (hasRank(progress) || progress.best != null) && <ProfileRankStats ranked={progress} personalId={personalId} />}
  </>
}

function PlayerProfileHeroWithHonors({
  playerId,
  ...rest
}: Omit<PlayerProfileHeroProps, 'honorOverride'> & { playerId: string }) {
  const { data: rankings } = usePlayerRankings()
  const honors = useRankingHonors(rankings)
  const honor = honors.byPlayerId[playerId]
  const executioner = honors.executioner?.playerId === playerId ? honors.executioner : undefined
  return <PlayerProfileHeroContent {...rest} honor={honor} executionerStage={executioner?.stage} executionerCount={executioner?.count} />
}

export function PlayerProfileHero({
  playerId,
  honorOverride,
  ...rest
}: PlayerProfileHeroProps) {
  if (honorOverride !== undefined) {
    return <PlayerProfileHeroContent {...rest} honor={honorOverride} />
  }
  if (playerId) {
    return <PlayerProfileHeroWithHonors playerId={playerId} {...rest} />
  }
  return <PlayerProfileHeroContent {...rest} />
}
