import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import {
  getExecutionerTheme,
  getExclusiveHonorTheme,
  visibleBettingHonor,
  type BettingHonor,
  type ExclusiveHonorTheme,
  type FrostbiteHonor,
  type GiantSlayerHonor,
  type HonorStage,
  type PlayerHonorEntry,
  type PodiumHonor,
  type StreakHonor,
} from '../lib/rankingHonors'
import { ExecutionerBackdrop } from './ExecutionerBackdrop'
import { HonorAnimation } from './HonorAnimation'
import { getHonorPortrait } from '../lib/honorBackdropRenderer'

export function ExclusiveShaderBackdrop({
  entry,
  executionerStage,
  variant = 'row',
}: {
  entry: PlayerHonorEntry
  executionerStage?: HonorStage
  variant?: 'row' | 'hero'
}) {
  const portrait = getHonorPortrait(entry)
  if (!portrait && executionerStage) {
    return (
      <>
        <ExecutionerBackdrop stage={executionerStage} variant={variant} />
        {entry.streak?.stage ? (
          <HonorAnimation fire={entry.streak.stage} overPortrait variant={variant} />
        ) : null}
      </>
    )
  }
  return <HonorAnimation portrait={portrait} fire={entry.streak?.stage} variant={variant} />
}

export function ExclusiveHairlineFrame({ theme }: { theme: ExclusiveHonorTheme }) {
  if (theme.frameLevel === 'quiet') {
    return (
      <>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-px"
          style={{
            background: `linear-gradient(90deg, ${theme.trimColor}88, ${theme.trimColor}44 45%, transparent 85%)`,
          }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-px"
          style={{
            background: `linear-gradient(90deg, ${theme.trimColor}77, ${theme.trimColor}33 45%, transparent 85%)`,
          }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-20 w-[2px]"
          style={{ background: `${theme.trimColor}aa` }}
        />
      </>
    )
  }

  if (theme.frameLevel === 'royal') {
    return (
      <>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-px"
          style={{
            background: `linear-gradient(90deg, ${theme.trimColor}33, ${theme.trimColor}bb 25%, ${theme.trimAccent}99 50%, ${theme.trimColor}55 80%, transparent)`,
          }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-px"
          style={{
            background: `linear-gradient(90deg, ${theme.trimColor}44, ${theme.trimColor}bb 25%, ${theme.trimAccent}88 50%, ${theme.trimColor}55 80%, transparent)`,
          }}
        />
        <span
          aria-hidden="true"
          className="honor-edge-gleam pointer-events-none absolute top-0 left-0 z-20 h-px w-1/4"
          style={{
            background: `linear-gradient(90deg, transparent, ${theme.trimAccent}, transparent)`,
          }}
        />
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-20 h-full w-2.5 opacity-80"
          viewBox="0 0 10 80"
          preserveAspectRatio="none"
        >
          <line x1="1.5" y1="0" x2="1.5" y2="80" stroke={theme.trimColor} strokeWidth="1.5" />
          <polygon points="1.5,35 5,40 1.5,45" fill={theme.trimAccent} />
        </svg>
      </>
    )
  }

  // Supreme (#1 Throne): double imperial metallic rim + sculpted both-side finials + twin gleam
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[2px]"
        style={{
          background: `linear-gradient(90deg, ${theme.trimColor}44, ${theme.trimColor}ee 18%, ${theme.trimAccent} 50%, ${theme.trimColor}ee 82%, ${theme.trimColor}44)`,
        }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-3 top-[3px] z-20 h-px opacity-45"
        style={{
          background: `linear-gradient(90deg, transparent, ${theme.trimAccent} 25%, #ffffff 50%, ${theme.trimAccent} 75%, transparent)`,
        }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[2px]"
        style={{
          background: `linear-gradient(90deg, ${theme.trimColor}55, ${theme.trimColor}ee 20%, ${theme.trimAccent} 50%, ${theme.trimColor}ee 80%, ${theme.trimColor}55)`,
        }}
      />
      <span
        aria-hidden="true"
        className="honor-edge-gleam pointer-events-none absolute top-0 left-0 z-20 h-[2px] w-2/5"
        style={{
          background: `linear-gradient(90deg, transparent, #ffffff, ${theme.trimAccent}, transparent)`,
        }}
      />
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 z-20 h-full w-3.5"
        viewBox="0 0 14 80"
        preserveAspectRatio="none"
      >
        <line x1="2" y1="0" x2="2" y2="80" stroke={theme.trimAccent} strokeWidth="2" />
        <polygon points="2,30 8.5,40 2,50" fill={theme.trimAccent} />
        <polygon points="2,35 5.5,40 2,45" fill="#ffffff" />
      </svg>
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 z-20 h-full w-3.5 opacity-90"
        viewBox="0 0 14 80"
        preserveAspectRatio="none"
      >
        <line x1="12" y1="0" x2="12" y2="80" stroke={theme.trimColor} strokeWidth="1.5" />
        <polygon points="12,32 6.5,40 12,48" fill={theme.trimAccent} />
      </svg>
    </>
  )
}

const ROMANS: Record<HonorStage, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
  4: 'IV',
  5: 'V',
}

function PodiumTag({ podium }: { podium: PodiumHonor }) {
  const { t } = useTranslation()

  if (podium.kind === 'top1') {
    const roman = ROMANS[podium.stage]
    const label =
      podium.count <= 1
        ? t('rankings.honorTop1Single', { roman })
        : t('rankings.honorTop1Finishes', { roman, count: podium.count })

    return (
      <span
        data-honor-kind="top1"
        data-honor-stage={podium.stage}
        className="font-serif-crest inline-flex max-w-full items-center gap-1.5 rounded-[3px] px-2.5 py-0.5 text-[11px] font-bold leading-tight tracking-[0.1em] uppercase"
        style={{
          background: 'linear-gradient(180deg, rgba(42, 26, 14, 0.92), rgba(20, 12, 7, 0.92))',
          border: '1px solid rgba(240, 195, 126, 0.85)',
          color: '#ffffff',
          boxShadow: '0 0 10px rgba(230, 170, 84, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.28)',
        }}
      >
        <svg className="h-3 w-3 shrink-0" viewBox="0 0 14 14" aria-hidden="true">
          <polygon points="7,0.5 13,7 7,13.5 1,7" fill="#f6ca81" stroke="#ffffff" strokeWidth="0.9" />
          <polygon points="7,3.5 10,7 7,10.5 4,7" fill="#ffffff" />
        </svg>
        <span className="truncate">{label}</span>
      </span>
    )
  }

  if (podium.kind === 'top2') {
    return (
      <span
        data-honor-kind="top2"
        data-honor-stage={podium.stage ?? 1}
        className="font-serif-crest inline-flex max-w-full items-center gap-1.5 rounded-[3px] px-2 py-0.5 text-[11px] leading-tight tracking-[0.08em] uppercase"
        style={{
          background: 'rgba(12, 12, 18, 0.82)',
          border: '1px solid rgba(216, 110, 88, 0.68)',
          color: '#ffb29e',
          boxShadow: 'inset 0 1px 0 rgba(246, 231, 194, 0.15)',
        }}
      >
        <svg className="h-2.5 w-2.5 shrink-0" viewBox="0 0 12 12" aria-hidden="true">
          <polygon points="6,0.5 11,6 6,11.5 1,6" fill="#d86e58" stroke="#f5e6c4" strokeWidth="0.7" />
        </svg>
        <span className="truncate">{t('rankings.honorTop2', { roman: ROMANS[podium.stage ?? 1] })}</span>
      </span>
    )
  }

  return (
    <span
      data-honor-kind="top3"
      data-honor-stage={podium.stage ?? 1}
      className="font-serif-crest inline-flex max-w-full items-center rounded-[2px] px-1.5 py-0.5 text-[11px] leading-tight tracking-[0.08em] uppercase"
      style={{
        background: 'rgba(12, 17, 26, 0.75)',
        border: '1px solid rgba(132, 174, 204, 0.45)',
        color: '#bdd4e6',
      }}
    >
      <span className="truncate">{t('rankings.honorTop3', { roman: ROMANS[podium.stage ?? 1] })}</span>
    </span>
  )
}

function StreakTag({ streak }: { streak: StreakHonor }) {
  const { t } = useTranslation()
  const s = streak.stage
  const border =
    s >= 4
      ? 'rgba(234, 118, 42, 0.78)'
      : s >= 3
        ? 'rgba(214, 128, 56, 0.65)'
        : 'rgba(176, 112, 54, 0.50)'
  const text = s >= 5 ? '#ffedd5' : s >= 3 ? '#f7d8b4' : '#e5c49c'
  const dot = s >= 4 ? '#f97316' : s >= 2 ? '#d97706' : '#b45309'
  const label =
    s >= 5
      ? t('rankings.honorStreakGodlike', { count: streak.count })
      : s === 4
        ? t('rankings.honorStreakUnstoppable', { count: streak.count })
        : t('rankings.honorStreak', { count: streak.count })

  return (
    <span
      data-honor-kind="streak"
      data-honor-stage={streak.stage}
      className="font-serif-crest inline-flex max-w-full items-center gap-1.5 rounded-[3px] px-2 py-0.5 text-[11px] leading-tight tracking-[0.09em] uppercase"
      style={{
        background: 'rgba(12, 8, 9, 0.80)',
        border: `1px solid ${border}`,
        color: text,
        boxShadow: 'inset 0 1px 0 rgba(255, 220, 180, 0.14)',
      }}
    >
      <svg className="h-2.5 w-2.5 shrink-0" viewBox="0 0 12 12" aria-hidden="true">
        <polygon points="6,0.5 11,6 6,11.5 1,6" fill={dot} stroke="#fef3c7" strokeWidth="0.8" />
      </svg>
      <span className="truncate">{label}</span>
    </span>
  )
}

function BettingTag({ betting }: { betting: BettingHonor }) {
  const { t } = useTranslation()
  const s = betting.stage
  const label =
    betting.count <= 1
      ? t('rankings.honorBetKingSingle')
      : t('rankings.honorBetKingConsecutive', { count: betting.count })
  const border =
    s >= 5
      ? '#fef08a'
      : s >= 4
        ? 'rgba(253, 224, 71, 0.90)'
        : s >= 3
          ? 'rgba(250, 204, 21, 0.78)'
          : s >= 2
            ? 'rgba(110, 231, 183, 0.78)'
            : 'rgba(52, 211, 153, 0.65)'
  const background =
    s >= 5
      ? 'linear-gradient(90deg, rgba(6, 64, 46, 0.98), rgba(88, 58, 6, 0.95))'
      : s >= 3
        ? 'linear-gradient(90deg, rgba(6, 46, 35, 0.95), rgba(52, 36, 6, 0.92))'
        : 'rgba(4, 32, 26, 0.92)'
  const color = s >= 5 ? '#ffffff' : s >= 4 ? '#fef9c3' : s >= 3 ? '#fef08a' : s >= 2 ? '#d1fae5' : '#a7f3d0'
  const gemFill = s >= 3 ? '#fde047' : '#34d399'

  return (
    <span
      data-honor-kind="betting"
      data-honor-stage={betting.stage}
      className="font-serif-crest inline-flex max-w-full items-center gap-1.5 rounded-[3px] px-2 py-0.5 text-[11px] font-bold leading-tight tracking-[0.09em] uppercase"
      style={{
        background,
        border: `1px solid ${border}`,
        color,
        boxShadow:
          s >= 4
            ? '0 0 12px rgba(250, 204, 21, 0.35), inset 0 1px 0 rgba(254, 249, 195, 0.3)'
            : 'inset 0 1px 0 rgba(167, 243, 208, 0.18)',
      }}
    >
      <svg className="h-2.5 w-2.5 shrink-0" viewBox="0 0 12 12" aria-hidden="true">
        <polygon points="6,0.5 11,6 6,11.5 1,6" fill={gemFill} stroke="#fef9c3" strokeWidth="0.8" />
      </svg>
      <span className="truncate">{label}</span>
    </span>
  )
}

export function BettingKingEmblem({
  stage,
  className = 'h-9 w-9',
}: {
  stage: HonorStage
  className?: string
}) {
  const uid = useId().replace(/:/g, '')
  const rim = stage >= 3 ? '#fde047' : '#6ee7b7'
  const core = stage >= 4 ? '#fef9c3' : '#34d399'
  const dark = '#062620'

  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center ${className}`}>
      <svg className="h-full w-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]" viewBox="0 0 48 48" aria-hidden="true">
        <defs>
          <linearGradient id={`jg-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="45%" stopColor={rim} />
            <stop offset="100%" stopColor="#059669" />
          </linearGradient>
        </defs>
        {stage >= 4 ? (
          <path
            d="M24 2 L31 11 L43 9 L38 20 L46 24 L38 28 L43 39 L31 37 L24 46 L17 37 L5 39 L10 28 L2 24 L10 20 L5 9 L17 11 Z"
            fill="none"
            stroke={rim}
            strokeWidth="1.3"
            opacity={stage === 5 ? 0.95 : 0.6}
          />
        ) : null}
        <polygon
          points="24,5 41,17 35,39 13,39 7,17"
          fill={dark}
          stroke={`url(#jg-${uid})`}
          strokeWidth={stage >= 3 ? 2.4 : 1.8}
        />
        <polygon points="24,11 35,24 24,37 13,24" fill={`url(#jg-${uid})`} opacity="0.92" />
        <polygon points="24,16 30,24 24,32 18,24" fill={dark} stroke={core} strokeWidth="1.2" />
        <circle cx="24" cy="24" r={stage >= 4 ? 3.2 : 2.3} fill={core} />
        {stage >= 3 ? (
          <path
            d="M16 11 L24 4 L32 11"
            fill="none"
            stroke="#fef08a"
            strokeWidth="2"
            strokeLinecap="round"
          />
        ) : null}
      </svg>
    </span>
  )
}

function GiantSlayerTag({ giantSlayer }: { giantSlayer: GiantSlayerHonor }) {
  const { t } = useTranslation()
  const s = giantSlayer.stage
  const key = `rankings.honorGiantSlayer${s}` as const
  const label = t(key, { count: giantSlayer.kills })
  const border =
    s >= 5
      ? 'rgba(254, 202, 202, 0.85)'
      : s >= 4
        ? 'rgba(248, 113, 113, 0.78)'
        : s >= 3
          ? 'rgba(220, 38, 38, 0.68)'
          : s >= 2
            ? 'rgba(185, 28, 28, 0.56)'
            : 'rgba(148, 163, 184, 0.45)'
  const background =
    s >= 5
      ? 'linear-gradient(90deg, rgba(56, 12, 15, 0.96), rgba(15, 16, 20, 0.96))'
      : s >= 4
        ? 'linear-gradient(90deg, rgba(42, 12, 15, 0.95), rgba(13, 15, 19, 0.95))'
        : s >= 3
          ? 'linear-gradient(90deg, rgba(28, 13, 15, 0.93), rgba(13, 15, 19, 0.93))'
          : 'rgba(15, 17, 22, 0.90)'
  const color = s >= 5 ? '#ffffff' : s >= 4 ? '#fee2e2' : s >= 3 ? '#fecaca' : s >= 2 ? '#e2e8f0' : '#cbd5e1'

  return (
    <span
      data-honor-kind="giant-slayer"
      data-honor-stage={s}
      className="font-serif-crest inline-flex max-w-full items-center gap-1.5 rounded-[3px] px-2 py-0.5 text-[11px] font-bold leading-tight tracking-[0.09em] whitespace-nowrap uppercase"
      style={{
        background,
        border: `1px solid ${border}`,
        color,
        boxShadow:
          s >= 4
            ? '0 0 14px rgba(220, 38, 38, 0.42), inset 0 1px 0 rgba(254, 202, 202, 0.22)'
            : 'inset 0 1px 0 rgba(203, 213, 225, 0.14)',
      }}
    >
      <svg
        className="h-3 w-3 shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M5 21L17 4" />
        <path d="M17 4C11.5 3 6.2 5.2 3.5 9.8C8.4 7.6 12.8 7.8 15.8 9.2" />
      </svg>
      <span className="truncate">{label}</span>
    </span>
  )
}

function FrostbiteTag({ frostbite }: { frostbite: FrostbiteHonor }) {
  const { t } = useTranslation()
  const s = frostbite.stage
  const label = t('rankings.honorFrostbite', { roman: ROMANS[s], count: frostbite.shutdowns })
  const border =
    s >= 5
      ? 'rgba(224, 242, 254, 0.90)'
      : s >= 4
        ? 'rgba(125, 211, 252, 0.85)'
        : s >= 3
          ? 'rgba(56, 189, 248, 0.78)'
          : s >= 2
            ? 'rgba(14, 165, 233, 0.68)'
            : 'rgba(56, 189, 248, 0.52)'
  const background =
    s >= 4
      ? 'linear-gradient(90deg, rgba(6, 36, 62, 0.96), rgba(9, 17, 32, 0.95))'
      : s >= 2
        ? 'linear-gradient(90deg, rgba(6, 28, 48, 0.94), rgba(9, 15, 28, 0.94))'
        : 'rgba(6, 20, 36, 0.92)'
  const color = s >= 5 ? '#ffffff' : s >= 4 ? '#e0f2fe' : s >= 3 ? '#bae6fd' : '#7dd3fc'

  return (
    <span
      data-honor-kind="frostbite"
      data-honor-stage={s}
      className="font-serif-crest inline-flex max-w-full items-center gap-1.5 rounded-[3px] px-2 py-0.5 text-[11px] font-bold leading-tight tracking-[0.09em] whitespace-nowrap uppercase"
      style={{
        background,
        border: `1px solid ${border}`,
        color,
        boxShadow:
          s >= 4
            ? '0 0 14px rgba(56, 189, 248, 0.42), inset 0 1px 0 rgba(224, 242, 254, 0.28)'
            : 'inset 0 1px 0 rgba(186, 230, 253, 0.16)',
      }}
    >
      <svg
        className="h-3 w-3 shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 2v20M4.93 7l14.14 10M19.07 7L4.93 17" />
        <path d="M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5" />
      </svg>
      <span className="truncate">{label}</span>
    </span>
  )
}

function ExecutionerTag({ stage }: { stage: HonorStage }) {
  const { i18n } = useTranslation()
  const label = `${ROMANS[stage]} · ${i18n.language.startsWith('vi') ? 'Đao phủ' : 'Executioner'}`
  return (
    <span
      data-honor-kind="executioner"
      data-honor-stage={stage}
      className="font-serif-crest inline-flex max-w-full items-center gap-1.5 rounded-[3px] px-2 py-0.5 text-[11px] font-bold leading-tight tracking-[0.09em] whitespace-nowrap uppercase"
      style={{
        background: 'linear-gradient(90deg, rgba(46, 16, 101, 0.96), rgba(15, 10, 28, 0.95))',
        border: '1px solid rgba(192, 132, 252, 0.85)',
        color: '#f5f3ff',
        boxShadow: '0 0 12px rgba(168, 85, 247, 0.38), inset 0 1px 0 rgba(233, 213, 255, 0.25)',
      }}
    >
      <svg className="h-2.5 w-2.5 shrink-0" viewBox="0 0 12 12" aria-hidden="true">
        <polygon points="6,0.5 11,6 6,11.5 1,6" fill="#c084fc" stroke="#f5f3ff" strokeWidth="0.8" />
      </svg>
      <span className="truncate">{label}</span>
    </span>
  )
}

export function ExclusiveHonorTags({
  entry,
  executionerStage,
  showStreak = true,
}: {
  entry: PlayerHonorEntry
  executionerStage?: HonorStage
  showStreak?: boolean
}) {
  const betting = visibleBettingHonor(entry)
  return (
    <>
      {entry.podium ? <PodiumTag podium={entry.podium} /> : null}
      {entry.giantSlayer ? <GiantSlayerTag giantSlayer={entry.giantSlayer} /> : null}
      {entry.frostbite ? <FrostbiteTag frostbite={entry.frostbite} /> : null}
      {executionerStage ? <ExecutionerTag stage={executionerStage} /> : null}
      {showStreak && entry.streak ? <StreakTag streak={entry.streak} /> : null}
      {betting ? <BettingTag betting={betting} /> : null}
    </>
  )
}

/**
 * Forged dark-fantasy rank medallion for standard/non-ranked leagues
 * and placement rows, scaled by podium prestige.
 */
export function ExclusiveRankMedallion({
  rank,
  label,
  entry,
  executionerStage,
}: {
  rank: number | null
  label?: string
  entry: PlayerHonorEntry
  executionerStage?: HonorStage
}) {
  const hasEntryVisual = Boolean(
    entry.podium || entry.giantSlayer || entry.frostbite || entry.betting || entry.streak,
  )
  const theme =
    !hasEntryVisual && executionerStage
      ? getExecutionerTheme(executionerStage)
      : getExclusiveHonorTheme(entry)
  const isSupreme = theme.frameLevel === 'supreme'
  const isQuiet = theme.frameLevel === 'quiet'
  const sizeClass = isSupreme ? 'h-10 w-10' : isQuiet ? 'h-8 w-8' : 'h-9 w-9'

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center ${sizeClass} ${theme.crestClass}`}
      style={theme.crestStyle}
    >
      <svg className={sizeClass} viewBox="0 0 40 42" aria-hidden="true">
        <path
          d="M20 2L36 10L33 29L20 39L7 29L4 10Z"
          fill="#101c36"
          stroke={theme.trimColor}
          strokeWidth={isSupreme ? '2.4' : '1.9'}
          strokeLinejoin="round"
        />
        {!isQuiet && (
          <path
            d="M20 5.5L32.5 12L30 27.5L20 35.5L10 27.5L7.5 12Z"
            fill="none"
            stroke={theme.trimAccent}
            strokeWidth={isSupreme ? '1.1' : '0.85'}
            strokeOpacity={isSupreme ? '0.9' : '0.65'}
            strokeLinejoin="round"
          />
        )}
      </svg>
      <span
        className={`font-serif-crest absolute font-bold ${isSupreme ? 'text-sm text-white' : 'text-xs text-[#f4ecdc]'}`}
      >
        {label ?? rank ?? '—'}
      </span>
    </span>
  )
}
