import { useRef, type CSSProperties, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { division, PLACEMENTS, type Ranked } from '../lib/ranked'
import {
  getExclusiveHonorTheme,
  type PlayerHonorEntry,
} from '../lib/rankingHonors'
import { usePlayerRankings } from '../hooks/usePlayerRankings'
import { useRankingHonors } from '../hooks/useRankingHonors'
import type { PlayerTitle } from '../types'
import { PlayerAvatar } from './PlayerAvatar'
import { PlayerTitleBadge } from './PlayerTitleBadge'
import { finishes, RankedBadge } from './RankCrest'
import { RankedFinish } from './Ranked'
import {
  BettingKingEmblem,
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
  personalId?: string
  showRankedProgress?: boolean
  extraActions?: ReactNode
  honorOverride?: PlayerHonorEntry
}

function UnrankedShield({ className = 'w-14 sm:w-16' }: { className?: string }) {
  return (
    <svg className={`shrink-0 drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)] ${className}`} viewBox="0 0 64 70" aria-hidden="true">
      <path d="M32 3 60 15 55 48 32 67 9 48 4 15Z" fill="#29345b" stroke="#a5b4fc" strokeWidth="3" />
      <path d="M32 9 54 19 50 45 32 60 14 45 10 19Z" fill="#121831" stroke="#697ab4" />
      <text x="32" y="46" textAnchor="middle" fill="#e0e7ff" fontSize="35" fontWeight="900">
        ?
      </text>
    </svg>
  )
}

function avatarRingClass(honor?: PlayerHonorEntry): string {
  if (!honor) return 'ring-2 ring-white/20'
  if (honor.podium?.kind === 'top1') {
    return 'ring-2 ring-violet-200 shadow-[0_0_22px_rgba(139,92,246,0.72)]'
  }
  if (honor.podium?.kind === 'top2') {
    return 'ring-2 ring-[#e6cfa0] shadow-[0_0_18px_rgba(200,170,110,0.58)]'
  }
  if (honor.podium?.kind === 'top3') {
    return 'ring-2 ring-[#9fc5e0] shadow-[0_0_14px_rgba(132,174,204,0.45)]'
  }
  if (honor.giantSlayer) {
    return honor.giantSlayer.stage >= 4
      ? 'ring-2 ring-red-300/90 shadow-[0_0_20px_rgba(220,38,38,0.65)]'
      : 'ring-2 ring-slate-300/80 shadow-[0_0_16px_rgba(185,28,28,0.45)]'
  }
  if (honor.streak) {
    return 'ring-2 ring-orange-400 shadow-[0_0_18px_rgba(234,88,12,0.65)]'
  }
  if (honor.betting) {
    return honor.betting.stage >= 3
      ? 'ring-2 ring-yellow-300 shadow-[0_0_20px_rgba(16,185,129,0.72)]'
      : 'ring-2 ring-emerald-300 shadow-[0_0_16px_rgba(16,185,129,0.55)]'
  }
  return 'ring-2 ring-white/20'
}

function heroBorderClass(honor?: PlayerHonorEntry): string {
  if (!honor) return 'border-slate-700/80 shadow-lg shadow-black/40'
  if (honor.podium?.kind === 'top1') {
    return 'border-violet-300/60 shadow-[0_16px_42px_rgba(88,28,135,0.42)]'
  }
  if (honor.podium?.kind === 'top2') {
    return 'border-[#c8aa6e]/55 shadow-[0_14px_34px_rgba(0,0,0,0.58)]'
  }
  if (honor.podium?.kind === 'top3') {
    return 'border-[#84aecc]/45 shadow-[0_12px_30px_rgba(0,0,0,0.52)]'
  }
  if (honor.giantSlayer) {
    return honor.giantSlayer.stage >= 4
      ? 'border-red-400/55 shadow-[0_16px_42px_rgba(127,29,29,0.42)]'
      : 'border-slate-400/45 shadow-[0_14px_34px_rgba(0,0,0,0.62)]'
  }
  if (honor.streak) {
    return 'border-orange-400/55 shadow-[0_14px_34px_rgba(124,45,18,0.40)]'
  }
  if (honor.betting) {
    return honor.betting.stage >= 3
      ? 'border-yellow-300/55 shadow-[0_14px_36px_rgba(6,78,59,0.48)]'
      : 'border-emerald-400/45 shadow-[0_12px_30px_rgba(6,78,59,0.36)]'
  }
  return 'border-slate-700/80 shadow-lg shadow-black/40'
}

function HeroRankedFooter({
  s,
  personalId,
  accentColor,
}: {
  s: Ranked
  personalId?: string
  accentColor?: string
}) {
  const { i18n } = useTranslation()
  const copy = (en: string, vi: string) => (i18n.language.startsWith('vi') ? vi : en)

  if (!s.finish) {
    const played = s.placements?.length ?? 0
    const ended = s.periods?.at(-1)?.ended_at
    const wins = s.placements?.filter((r) => r === 'W').length ?? 0
    return (
      <div className="relative z-20 mt-4 border-t border-white/15 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-100 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] sm:text-sm">
          <span>
            {copy('Placement matches', 'Trận phân hạng')} · {played}/{PLACEMENTS}
            {s.previousRank != null ? (
              <span className="ml-2 text-xs font-medium text-slate-300">
                ({copy('Last season', 'Mùa trước')} · {division(s.previousRank).label})
              </span>
            ) : null}
          </span>
          <span className="text-indigo-200">
            {wins} {copy('W', 'thắng')} · {played - wins} {copy('L', 'thua')}
          </span>
        </div>
        <ol className="my-2.5 grid grid-cols-5 gap-2">
          {Array.from({ length: PLACEMENTS }, (_, i) => {
            const result = s.placements?.[i]
            return (
              <li
                key={i}
                className={
                  'rounded-lg border py-1.5 text-center text-xs font-bold backdrop-blur-[2px] sm:py-2 sm:text-sm ' +
                  (result === 'W'
                    ? 'border-emerald-300/80 bg-emerald-500/20 text-emerald-100'
                    : result === 'L'
                      ? 'border-rose-300/80 bg-rose-500/20 text-rose-100'
                      : 'border-dashed border-slate-500/75 bg-[#070a12]/55 text-slate-300')
                }
              >
                {result === 'W' ? copy('Win', 'Thắng') : result === 'L' ? copy('Loss', 'Thua') : i + 1}
              </li>
            )
          })}
        </ol>
        <p className="text-xs leading-relaxed text-slate-200/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
          {ended
            ? copy('Season ended before placement.', 'Mùa giải đã kết thúc trước khi phân hạng.')
            : played === PLACEMENTS
              ? copy(
                  'All five played. Your rank will be revealed when this tournament ends.',
                  'Đã chơi đủ 5 trận. Hạng sẽ được công bố khi giải đấu kết thúc.',
                )
              : copy(
                  'Play five rated matches. Your rank unlocks at tournament finish. Wins count toward recovery.',
                  'Chơi 5 trận tính điểm. Hạng được công bố khi giải đấu kết thúc. Trận thắng được tính vào hồi phục.',
                )}
        </p>
        {s.best != null ? (
          <p className="mt-2.5 border-t border-white/15 pt-2.5 text-xs text-slate-200">
            {copy('Personal best', 'Kỷ lục cá nhân')} · {division(s.best).label} · {s.best} RP
          </p>
        ) : null}
      </div>
    )
  }

  const official = division(s.official)
  const live = division(s.rp)
  const target = division(live.next)
  const next = target.label === live.label ? `${live.next} RP` : target.label
  const peak = (n?: number) => (n == null ? '—' : `${division(n).label} · ${n} RP`)
  const [rim, , stone] = finishes[official.index]!
  const ended = s.periods?.at(-1)?.ended_at
  const progress = 50 + live.rp - live.next

  return (
    <div className="relative z-20 mt-4 border-t border-white/15 pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <span
            className="text-base font-black tracking-tight drop-shadow-[0_1px_5px_rgba(0,0,0,0.95)] sm:text-lg"
            style={{ color: rim }}
          >
            {official.label}
          </span>
          {!ended && official.label !== live.label ? (
            <span className="text-xs font-bold" style={{ color: rim }}>
              ({copy('Projected', 'Dự kiến')} · {live.label})
            </span>
          ) : null}
        </div>
        <strong className="text-lg font-black tracking-tight text-white tabular-nums drop-shadow-[0_1px_5px_rgba(0,0,0,0.98)] sm:text-xl">
          {live.rp}{' '}
          <span className="text-xs font-bold tracking-wider" style={{ color: rim }}>
            RP
          </span>
        </strong>
      </div>

      {!ended ? (
        <>
          <div className="mt-2.5 flex items-center justify-between gap-2 text-xs font-semibold text-slate-100 sm:text-sm">
            <span>
              {live.next - live.rp} RP → {next}
            </span>
            <span className="text-xs text-slate-300 tabular-nums">{progress} / 50</span>
          </div>
          <div
            role="progressbar"
            aria-label={next}
            aria-valuemin={0}
            aria-valuemax={50}
            aria-valuenow={progress}
            className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/15"
          >
            <div
              className="h-full rounded-full"
              style={{
                width: `${progress * 2}%`,
                background: `linear-gradient(90deg, ${accentColor ?? stone}, ${rim})`,
                boxShadow: `0 0 12px ${stone}`,
              }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-200/90">
            {s.wins < 10
              ? `${copy('Recovery wins', 'Trận thắng hồi phục')} ${s.wins}/10 · +10 RP ${copy('per win', 'mỗi trận thắng')}`
              : '1.5× RP'}
          </p>
        </>
      ) : null}

      <dl className="mt-3.5 grid grid-cols-2 gap-3 border-t border-white/15 pt-3 text-xs sm:text-sm">
        {[
          [copy('Season peak', 'Đỉnh mùa'), peak(s.peak)],
          [copy('Personal best', 'Kỷ lục cá nhân'), peak(s.best)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-slate-300">{label}</dt>
            <dd className="mt-0.5 font-semibold text-slate-100">{value}</dd>
          </div>
        ))}
      </dl>

      {personalId && !ended ? <RankedFinish Badge={RankedBadge} s={s} player={personalId} /> : null}
    </div>
  )
}

function PlayerProfileHeroContent({
  name,
  avatarUrl,
  subtitle,
  title,
  ranked,
  personalId,
  showRankedProgress = true,
  extraActions,
  honor,
}: Omit<PlayerProfileHeroProps, 'playerId' | 'honorOverride'> & { honor?: PlayerHonorEntry }) {
  const heroRef = useRef<HTMLElement>(null)
  const anchorRef = useRef<HTMLDivElement>(null)
  const theme = honor ? getExclusiveHonorTheme(honor) : null

  const rankedOfficialDiv = ranked?.finish ? division(ranked.official) : null
  const tierColor = rankedOfficialDiv ? finishes[rankedOfficialDiv.index]![0] : undefined
  const showCrest = Boolean(ranked)

  return (
    <section
      ref={heroRef}
      data-profile-hero="true"
      data-podium-honor={honor?.podium?.kind}
      data-giant-slayer-honor={honor?.giantSlayer?.stage}
      data-streak-honor={honor?.streak?.stage}
      data-betting-honor={honor?.betting?.stage}
      className={`relative isolate mb-5 overflow-hidden rounded-2xl border bg-[#0b111e] p-4 text-slate-100 sm:mb-6 sm:p-6 ${heroBorderClass(honor)}`}
      style={
        honor && theme
          ? ({
              backgroundColor: '#090b10',
              backgroundImage: theme.fallbackBg,
              '--gleam-dur': theme.gleamDur,
            } as CSSProperties)
          : {
              backgroundImage:
                'radial-gradient(ellipse at 14% 28%, rgba(16, 185, 129, 0.14), transparent 56%), linear-gradient(120deg, #0d1424 0%, #090e1a 82%)',
            }
      }
    >
      {honor ? (
        <ExclusiveShaderBackdrop
          entry={honor}
          rowRef={heroRef}
          anchorRef={anchorRef}
          variant="hero"
        />
      ) : null}
      {honor && theme ? <ExclusiveHairlineFrame theme={theme} /> : null}

      <div className="relative z-20 flex flex-wrap items-center gap-4">
        <div ref={anchorRef} className="relative shrink-0">
          <PlayerAvatar
            name={name}
            avatarUrl={avatarUrl}
            size="xl"
            tone="dark"
            className={avatarRingClass(honor)}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1
              tabIndex={-1}
              className="break-words text-xl font-black tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.98)] sm:text-2xl"
            >
              {name}
            </h1>
            {title ? <PlayerTitleBadge title={title} size="md" tone="dark" /> : null}
          </div>

          <p
            className="mt-1 text-sm font-semibold drop-shadow-[0_1px_5px_rgba(0,0,0,0.95)]"
            style={{ color: tierColor ?? theme?.deltaTint ?? '#6ee7b7' }}
          >
            {subtitle}
          </p>

          {honor ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <ExclusiveHonorTags entry={honor} />
            </div>
          ) : null}

          {extraActions ? <div className="mt-2">{extraActions}</div> : null}
        </div>

        {showCrest || honor?.betting ? (
          <div className="flex shrink-0 items-center gap-2.5">
            {ranked ? (
              ranked.finish ? (
                <span
                  className={`inline-flex items-center justify-center ${theme?.crestClass ?? ''}`}
                  style={theme?.crestStyle}
                >
                  <RankedBadge className="w-16 drop-shadow-xl sm:w-20" score={ranked.official} />
                </span>
              ) : (
                <UnrankedShield className="w-12 sm:w-14" />
              )
            ) : null}
            {honor?.betting ? (
              <span className="honor-crest-jade inline-flex items-center justify-center">
                <BettingKingEmblem stage={honor.betting.stage} className="h-12 w-12 sm:h-14 sm:w-14" />
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {ranked && showRankedProgress ? (
        <HeroRankedFooter s={ranked} personalId={personalId} accentColor={theme?.trimColor} />
      ) : null}
    </section>
  )
}

function PlayerProfileHeroWithHonors({
  playerId,
  ...rest
}: Omit<PlayerProfileHeroProps, 'honorOverride'> & { playerId: string }) {
  const { data: rankings } = usePlayerRankings()
  const honors = useRankingHonors(rankings)
  const honor = honors.byPlayerId[playerId]
  return <PlayerProfileHeroContent {...rest} honor={honor} />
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
