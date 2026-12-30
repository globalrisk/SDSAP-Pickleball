import { RankedStreak } from './RankedStreak'
import { useEffect, useRef, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useMyPlayerAccount } from '../hooks/useBets'
import { useLeague } from '../context/LeagueContext'
import { useLeagueHolidayTheme } from '../features/holiday-theme/LeagueHolidayThemeContext'
import { CONVERGENCE_SCORING, division, hasRank, PLACEMENTS, TIER_LEGEND_SCORES, usesClimbBoost, usesRoundedRp, type Ranked } from '../lib/ranked'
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
import { PlayerTitleBadge } from './PlayerTitleBadge'
import { PlayerAvatar } from './PlayerAvatar'
import { RankingPodium } from './RankingPodium'
import { RankProgress } from './RankProgress'
import {
  ExclusiveHairlineFrame,
  ExclusiveHonorTags,
  ExclusiveRankMedallion,
  ExclusiveShaderBackdrop,
} from './ExclusiveHonorFx'

import { RankCrest, RankedBadge, finishes } from './RankCrest'
function useCopy() {
  const {i18n} = useTranslation()
  return (en:string, vi:string) => i18n.language.startsWith('vi') ? vi : en
}

export function RankedFinish({s,player,Badge}: {s:Ranked;player:string;Badge:typeof RankCrest}) {
  const f = s.finish
  const dialog = useRef<HTMLDialogElement>(null)
  const { i18n } = useTranslation()
  const lang = i18n.language
  const copy = useCopy()
  const placementScore = f?.reveal ? s.placementRp ?? f.score : f ? undefined : s.placementRp
  const revealed = placementScore != null
  const key = revealed ? ['placement',player,s.periods?.at(-1)?.started_at ?? s.q].join(':') : ['rp',player,f?.id,f?.score].join(':')
  const major = revealed || (f?.promotion && division(f.score).index > division(f.previous).index)
  const title = revealed ? copy('Rank revealed','Công bố hạng') : copy('Promoted','Thăng hạng')
  useEffect(() => {
    if (!major || !dialog.current?.showModal) return
    try {
      if (!localStorage.getItem(key)) {
        dialog.current.showModal()
        localStorage.setItem(key,'seen')
      }
    } catch { /* Inline recap remains available. */ }
  },[key,major])
  const score = placementScore ?? f?.score
  if (score == null) return null
  const placementResult = revealed && <strong className="block">{copy('Placements complete','Đã hoàn tất phân hạng')}</strong>
  const result = <div className="space-y-1">
    {f ? <>
      {f.promotion && <strong className="block">{copy('Promoted','Thăng hạng')} · {division(f.previous, lang).label} → {division(f.score, lang).label}</strong>}
      <span>{copy('Last tournament finish','Kết quả cuối giải gần nhất')} · {division(f.score, lang).label}</span>
      {f.record && <strong className="block">{copy('New personal best','Kỷ lục cá nhân mới')}</strong>}
    </> : <>{placementResult}<span>{division(score, lang).label}</span></>}
  </div>
  return <>
    <div className={'mt-4 rounded-xl border border-emerald-400/35 bg-emerald-950/65 p-3 text-sm text-emerald-100 ' + (f?.promotion || f?.record ? 'rank-rise' : '')}>{result}</div>
    {major && <dialog aria-label={title} ref={dialog} className="m-auto h-dvh max-h-none w-screen max-w-none bg-[#070a12] text-center text-white backdrop:bg-[#070a12]">
      <div className="rank-rise flex h-full flex-col items-center justify-center gap-6 p-5">
        <p className="text-sm font-bold tracking-[.2em] text-emerald-300 uppercase">{title}</p>
        <Badge className="w-52 drop-shadow-xl" score={score}/><h2 className="text-4xl font-black">{division(score, lang).label}</h2>
        {revealed ? placementResult : result}
        <button className="rounded-full bg-emerald-500 px-8 py-3 font-bold text-slate-950 hover:bg-emerald-400" onClick={()=>dialog.current?.close()}>{copy('Continue','Tiếp tục')}</button>
      </div>
    </dialog>}
  </>
}
function Placements({s,name,avatarUrl}:{s:Ranked;name:string;avatarUrl?:string|null}) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const copy = useCopy()
  const played = s.placements?.length ?? 0
  const ended = s.periods?.at(-1)?.ended_at
  const wins = s.placements?.filter(r=>r==='W').length ?? 0
  return <section className="relative mb-4 overflow-hidden rounded-2xl border border-indigo-400/25 bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950 p-5 text-white shadow-lg">
    <div className="flex items-center gap-3">
      <svg className="w-14 shrink-0" viewBox="0 0 64 70" aria-hidden="true">
        <path d="M32 3 60 15 55 48 32 67 9 48 4 15Z" fill="#29345b" stroke="#a5b4fc" strokeWidth="3"/>
        <path d="M32 9 54 19 50 45 32 60 14 45 10 19Z" fill="#121831" stroke="#697ab4"/>
        <text x="32" y="46" textAnchor="middle" fill="#e0e7ff" fontSize="35" fontWeight="900">?</text>
      </svg>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          {avatarUrl ? <PlayerAvatar name={name} avatarUrl={avatarUrl} size="xs" tone="dark"/> : null}
          <p className="truncate text-sm text-indigo-100">{name}</p>
        </div>
        <h2 className="text-2xl font-black">{copy('Unranked','Chưa xếp hạng')}</h2>
        {s.previousRank != null && <p className="text-xs text-indigo-200">{copy('Last season','Mùa trước')} · {division(s.previousRank, lang).label}</p>}
      </div>
    </div>
    <div className="mt-4 flex justify-between text-sm font-semibold">
      <span>{copy('Placement matches','Trận phân hạng')} · {played}/{PLACEMENTS}</span>
      <span className="text-indigo-200">{wins} {copy('W','thắng')} · {played-wins} {copy('L','thua')}</span>
    </div>
    <ol className="my-3 grid grid-cols-5 gap-2">
      {Array.from({length:PLACEMENTS},(_,i)=>{
        const result=s.placements?.[i]
        return <li key={i} className={'rounded-lg border py-2 text-center text-sm font-bold '+(result==='W'?'border-emerald-300 bg-emerald-400/20 text-emerald-200':result==='L'?'border-rose-300 bg-rose-400/20 text-rose-200':'border-dashed border-slate-500 bg-white/5 text-slate-300')}>
          {result==='W'?copy('Win','Thắng'):result==='L'?copy('Loss','Thua'):i+1}
        </li>
      })}
    </ol>
    <p className="text-xs leading-relaxed text-slate-200">{ended ? copy('Season ended before placement.','Mùa giải đã kết thúc trước khi phân hạng.') : copy('Your rank unlocks after five rated matches.','Hạng được công bố sau 5 trận tính điểm.')}</p>
    {s.best!=null && <p className="mt-3 border-t border-white/15 pt-3 text-xs">{copy('Personal best','Kỷ lục cá nhân')} · {division(s.best, lang).label}</p>}
  </section>
}

export function Progress({s,name,avatarUrl,personal,Badge=RankCrest}:{s:Ranked;name:string;avatarUrl?:string|null;personal?:string;Badge?:typeof RankCrest}) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const copy = useCopy()
  if (!hasRank(s)) return <Placements s={s} name={name} avatarUrl={avatarUrl}/>
  const live = division(s.rp, lang)
  const peak = (n?:number) => n == null ? '—' : division(n, lang).label
  const [rim,,stone,shadow] = finishes[live.index]!
  const season = s.periods?.at(-1)
  const ended = season?.ended_at
  return <section className="relative isolate mb-4 overflow-hidden rounded-2xl border border-slate-700/70 bg-slate-950 p-4 text-white shadow-lg sm:p-5"
    style={{backgroundImage:'radial-gradient(ellipse at 10% 12%, '+shadow+'aa, transparent 55%),linear-gradient(116deg,#12233a,#0b1326 80%)'}}>
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 opacity-15"
      style={{backgroundImage:'repeating-linear-gradient(120deg,transparent 0 30px,'+rim+'45 31px, transparent 32px)',maskImage:'linear-gradient(to right,transparent 35%, black)'}}/>
    <div className="flex items-center gap-2 sm:gap-4">
      <div className="relative -ml-2 w-[24%] max-w-32 shrink-0">
        <div className="absolute inset-3 -z-10 rounded-full blur-xl" style={{background:stone,opacity:.5}}/>
        <Badge score={s.rp} className="w-full drop-shadow-lg"/>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {avatarUrl ? <PlayerAvatar name={name} avatarUrl={avatarUrl} size="xs" tone="dark"/> : null}
          <p className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-slate-200"><span className="truncate">{name}</span><RankedStreak ranked={s} /></p>
        </div>
        <h2 className="mt-0.5 text-[clamp(1.2rem,5.5vw,2rem)] leading-tight font-black tracking-tight" style={{color:rim}}>{live.label}</h2>
      </div>
    </div>
    {!ended && <div className="mt-3">
      <RankProgress score={s.rp} accent={rim} fill={stone} />
      {usesClimbBoost(season?.scoring_version) && s.climbBoost && (
        <p className="mt-2 inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/12 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
          <span aria-hidden="true" className="inline-block size-1.5 shrink-0 rounded-full bg-emerald-400" />
          <span>{copy('Climb boost active', 'Đang tăng tốc leo hạng')}</span>
        </p>
      )}
      {!usesRoundedRp(season?.scoring_version) && s.wins < 10 && <p className="mt-2 text-xs text-slate-300">{copy('Recovery wins','Trận thắng hồi phục')} {s.wins}/10</p>}
    </div>}
    <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-white/15 pt-3 text-sm">
      {[[copy('Season peak','Đỉnh mùa'),peak(s.peak)],[copy('Personal best','Kỷ lục cá nhân'),peak(s.best)]].map(([label,value])=><div key={label}><dt className="text-xs text-slate-300">{label}</dt><dd className="mt-0.5 font-semibold">{value}</dd></div>)}
    </dl>
    {personal && !s.periods?.at(-1)?.ended_at && <RankedFinish Badge={Badge} s={s} player={personal}/>}
  </section>
}

function ExclusiveRankedRow({
  p,
  to,
  isMe,
  entry,
  executionerStage,
  executionerCount,
}: {
  p: PlayerRankingRow
  to: string
  isMe: boolean
  entry: PlayerHonorEntry
  executionerStage?: HonorStage
  executionerCount?: number
}) {
  const { t, i18n } = useTranslation()
  const { quietHonors } = useLeagueHolidayTheme()
  const rowRef = useRef<HTMLAnchorElement>(null)
  const s = p.ranked!
  const div = division(s.rp, i18n.language)
  const hasEntryVisual = Boolean(
    entry.podium || entry.giantSlayer || entry.frostbite || visibleBettingHonor(entry) || entry.streak,
  )
  const theme =
    !hasEntryVisual && executionerStage
      ? getExecutionerTheme(executionerStage)
      : getExclusiveHonorTheme(entry)
  const rimColor = finishes[div.index]![0]

  return (
    <Link
      data-scroll-row={p.id} data-members={p.id} ref={rowRef}
      to={to}
      data-podium-honor={entry.podium?.kind}
      data-giant-slayer-honor={entry.giantSlayer?.stage}
      data-frostbite-honor={entry.frostbite?.stage}
      data-executioner-honor={executionerStage}
      data-streak-honor={entry.streak?.stage}
      data-betting-honor={visibleBettingHonor(entry)?.stage}
      className={
        quietHonors
          ? `ds-interactive group relative isolate flex min-h-14 items-center gap-2 overflow-hidden border-b border-ds-border-subtle bg-ds-surface px-3 py-3 text-sm tabular-nums last:border-0 hover:bg-ds-elevated min-[420px]:gap-3 ${isMe ? 'bg-ds-accent-surface shadow-[inset_3px_0_0_var(--color-ds-accent)]' : ''}`
          : `relative isolate flex items-center gap-1.5 overflow-hidden border-b border-black/80 bg-[#090b10] px-2.5 text-sm tabular-nums last:border-0 min-[420px]:gap-3 min-[420px]:px-3.5 ${theme.padYClass}`
      }
      style={
        quietHonors
          ? undefined
          : ({
              backgroundColor: '#090b10',
              backgroundImage: theme.fallbackBg,
              '--gleam-dur': theme.gleamDur,
              ...(isMe ? { boxShadow: 'inset 3px 0 0 #10b981' } : {}),
            } as CSSProperties)
      }
    >
      <ExclusiveShaderBackdrop entry={entry} executionerStage={executionerStage} />
      <ExclusiveHairlineFrame theme={theme} />

      <div
        className={
          quietHonors
            ? 'relative z-20 w-7 shrink-0 text-center font-bold text-ds-text'
            : `font-serif-crest relative z-20 w-6 shrink-0 text-center drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] ${theme.rankTextClass}`
        }
        style={quietHonors ? undefined : { color: theme.rankTint }}
      >
        {p.rank ?? '—'}
        {s.movement !== 0 && (
          <div
            className="font-sans text-xs font-semibold"
            style={{
              color: quietHonors
                ? s.movement > 0
                  ? 'var(--color-ds-accent-soft)'
                  : 'var(--color-ds-danger)'
                : theme.trimAccent,
            }}
          >
            {s.movement > 0 ? '↑' : '↓'}
            {Math.abs(s.movement)}
          </div>
        )}
      </div>

      {p.rank !== null && (
        <div
          className="relative z-20 flex shrink-0 items-center justify-center"
        >
          <span
            className={`inline-flex ${quietHonors ? '' : theme.crestClass}`}
            style={quietHonors ? undefined : theme.crestStyle}
          >
            <RankedBadge className={quietHonors ? 'w-11 min-[420px]:w-13' : theme.crestSizeClass} score={s.rp} />
          </span>
        </div>
      )}

      <PlayerAvatar name={p.name} avatarUrl={p.avatarUrl} size="md" tone="dark" className="relative z-20" />

      <div className="relative z-20 min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={
              quietHonors
                ? 'truncate font-bold text-ds-text group-hover:text-ds-accent'
                : `truncate drop-shadow-[0_1px_5px_rgba(0,0,0,0.98)] ${theme.nameTextClass}`
            }
          >
            {p.name}
          </span>
          <RankedStreak ranked={p.ranked} />
        </div>
        {p.title && <PlayerTitleBadge title={p.title} tone="dark" />}
        <div>
          <span
            className={`text-xs font-bold ${quietHonors ? '' : 'drop-shadow-[0_1px_4px_rgba(0,0,0,0.98)]'}`}
            style={{ color: quietHonors ? 'var(--color-ds-text)' : rimColor }}
          >
            {div.label}
          </span>
          {!p.provisional && (
            <span className={`text-xs ${quietHonors ? 'text-ds-muted' : 'text-[#b8b6c4] drop-shadow-[0_1px_4px_rgba(0,0,0,0.98)]'}`}>
              {' '}
              · {t('rankings.ratedMatches', { count: p.matchesPlayed })}
            </span>
          )}
        </div>
        <div className="mt-1.5 flex flex-wrap items-start gap-1.5">
          <ExclusiveHonorTags
            entry={entry}
            executionerStage={executionerStage}
            executionerCount={executionerCount}
          />
        </div>
      </div>
    </Link>
  )
}

function ExclusivePlacementRow({
  p,
  to,
  isMe,
  entry,
  executionerStage,
  executionerCount,
}: {
  p: PlayerRankingRow
  to: string
  isMe: boolean
  entry: PlayerHonorEntry
  executionerStage?: HonorStage
  executionerCount?: number
}) {
  const copy = useCopy()
  const { quietHonors } = useLeagueHolidayTheme()
  const rowRef = useRef<HTMLAnchorElement>(null)
  const hasEntryVisual = Boolean(
    entry.podium || entry.giantSlayer || entry.frostbite || visibleBettingHonor(entry) || entry.streak,
  )
  const theme =
    !hasEntryVisual && executionerStage
      ? getExecutionerTheme(executionerStage)
      : getExclusiveHonorTheme(entry)

  return (
    <Link
      data-scroll-row={p.id} data-members={p.id} ref={rowRef}
      to={to}
      data-podium-honor={entry.podium?.kind}
      data-giant-slayer-honor={entry.giantSlayer?.stage}
      data-frostbite-honor={entry.frostbite?.stage}
      data-executioner-honor={executionerStage}
      data-streak-honor={entry.streak?.stage}
      data-betting-honor={visibleBettingHonor(entry)?.stage}
      className={
        quietHonors
          ? `ds-interactive group relative isolate flex min-h-14 items-center gap-3 overflow-hidden border-b border-ds-border-subtle bg-ds-surface px-4 py-3 text-sm last:border-0 hover:bg-ds-elevated ${isMe ? 'bg-ds-accent-surface shadow-[inset_3px_0_0_var(--color-ds-accent)]' : ''}`
          : `relative isolate flex items-center gap-3 overflow-hidden border-b border-black/80 bg-[#090b10] px-4 text-sm last:border-0 ${theme.padYClass}`
      }
      style={
        quietHonors
          ? undefined
          : ({
              backgroundColor: '#090b10',
              backgroundImage: theme.fallbackBg,
              '--gleam-dur': theme.gleamDur,
              ...(isMe ? { boxShadow: 'inset 3px 0 0 #10b981' } : {}),
            } as CSSProperties)
      }
    >
      <ExclusiveShaderBackdrop entry={entry} executionerStage={executionerStage} />
      <ExclusiveHairlineFrame theme={theme} />

      <span className="relative z-20 shrink-0">
        <ExclusiveRankMedallion rank={null} label="?" entry={entry} executionerStage={executionerStage} />
      </span>

      <PlayerAvatar name={p.name} avatarUrl={p.avatarUrl} size="sm" tone="dark" className="relative z-20" />

      <span className="relative z-20 min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span
            className={
              quietHonors
                ? 'truncate font-bold text-ds-text group-hover:text-ds-accent'
                : `truncate drop-shadow-[0_1px_5px_rgba(0,0,0,0.98)] ${theme.nameTextClass}`
            }
          >
            {p.name}
          </span>
          <RankedStreak ranked={p.ranked} />
        </span>
        <span className="mt-1.5 flex flex-wrap items-start gap-1.5">
          <ExclusiveHonorTags
            entry={entry}
            executionerStage={executionerStage}
            executionerCount={executionerCount}
          />
        </span>
      </span>

      <span
        className={`relative z-20 shrink-0 text-xs font-semibold ${quietHonors ? 'text-ds-muted' : 'drop-shadow-[0_1px_4px_rgba(0,0,0,0.98)]'}`}
        style={quietHonors ? undefined : { color: theme.deltaTint }}
      >
        {copy('Placement', 'Phân hạng')} {p.ranked?.placements?.length ?? 0}/{PLACEMENTS}
      </span>
    </Link>
  )
}

export function LiveBoard({rows, honors}:{rows:PlayerRankingRow[]; honors?:RankingHonors}) {
  const account = useMyPlayerAccount()
  const {leaguePath} = useLeague()
  const copy = useCopy()
  const {t, i18n} = useTranslation()
  const lang = i18n.language
  const season = rows[0]?.ranked?.periods?.at(-1)
  const me = rows.find(p=>p.id===account.data?.playerId && p.status==='active')
  const podiumRows = selectPodiumRows(rows, honors)
  const podiumIds = new Set(podiumRows.map(p => p.id))
  const listRows = rows.filter(p => !podiumIds.has(p.id))
  return <>
    <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-100">
      {!season?.ended_at && <span aria-hidden="true" className="inline-block size-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]"/>}
      <span>{copy('Ranked season','Mùa xếp hạng')} {rows[0]?.ranked?.q} · {season?.ended_at ? copy('Ended','Đã kết thúc') : copy('Live','Đang diễn ra')}</span>
    </h2>
    {me?.ranked && <Progress Badge={RankedBadge} s={me.ranked} name={me.name} avatarUrl={me.avatarUrl ?? account.data?.avatarUrl} personal={me.id}/>}
    <details className="mb-3 rounded-xl border border-slate-700/75 bg-slate-900/75 px-4 text-sm text-slate-300">
      <summary className="cursor-pointer py-3 font-semibold text-slate-100 hover:text-white">{copy('How ranked works','Cách hoạt động của xếp hạng')}</summary>
      <p className="pb-3">{copy('Your rank unlocks after five rated matches each season and updates after every rated result.', 'Hạng được công bố sau 5 trận tính điểm mỗi mùa và cập nhật sau mỗi trận tính điểm.')}</p>
      {usesClimbBoost(season?.scoring_version)
        ? <p className="pb-3">{copy('Each season starts below your estimated matchmaking skill. Placement wins count more, and Climb Boost helps you recover your rank after placements. Glowing arrows beside your name signal a win-streak bonus.', 'Mỗi mùa bắt đầu dưới mức kỹ năng ghép trận ước tính. Trận thắng phân hạng có trọng số cao hơn, và Tăng tốc leo hạng giúp bạn lấy lại hạng sau phân hạng. Mũi tên phát sáng bên cạnh tên báo hiệu thưởng chuỗi thắng.')}</p>
        : season?.scoring_version === CONVERGENCE_SCORING
          ? <p className="pb-3">{copy('Rank progression adjusts as your rank approaches your estimated skill. Glowing arrows beside your name signal a win-streak bonus.', 'Tiến độ leo hạng thay đổi khi hạng tiến gần đến trình độ ước tính. Mũi tên phát sáng bên cạnh tên báo hiệu thưởng chuỗi thắng.')}</p>
          : <p className="pb-3">{copy('The league administrator opens and closes each season. Your first 10 rated wins help you recover your rank.', 'Quản trị viên mở và kết thúc từng mùa. 10 trận thắng tính điểm đầu tiên giúp bạn lấy lại hạng.')}</p>}
      <p className="pb-3">{copy('Only tournament finishes set records. Iron through Diamond have four divisions each, from IV to I.', 'Chỉ kết quả cuối giải mới xác lập kỷ lục. Từ Sắt đến Kim Cương, mỗi bậc có bốn hạng từ IV đến I.')}</p>
      <ul className="grid grid-cols-2 gap-x-3 pb-4 text-xs text-slate-200">{TIER_LEGEND_SCORES.map(n=><li key={n} className="flex items-center gap-1.5 border-b border-slate-800 py-1 font-bold"><RankedBadge className="w-10 shrink-0" score={n}/>{division(n, lang).name}</li>)}</ul>
    </details>
    <p className="mb-3 text-xs text-slate-400">{season?.ended_at ? copy('Final standings','Kết quả cuối mùa') : copy('Live standings','Bảng trực tiếp')}</p>
    <RankingPodium rows={podiumRows} mode="ranked" honors={honors} meId={me?.id} playerPath={id => leaguePath('/players/' + id)} />
    {listRows.length > 0 && (
      <div className="overflow-hidden rounded-2xl border border-[#2B3D58] bg-[#111C2E] text-[#F8FAFC] shadow-[0_10px_28px_-12px_rgba(2,6,23,0.72)]">
        {listRows.map((p, i) => {
          if (p.provisional || p.status === 'inactive') {
            const inactive = p.status === 'inactive'
            const heading = inactive ? copy('Inactive', 'Tạm nghỉ') : copy('Unranked', 'Chưa xếp hạng')
            const last = listRows[i - 1]
            const first = !last || last.status !== p.status || (!inactive && !last.provisional)
            const placementHonor = !inactive ? honors?.byPlayerId?.[p.id] : undefined
            const placementExec = !inactive && honors?.executioner && honors.executioner.playerId === p.id ? honors.executioner : undefined
            return <div key={p.id} data-scroll-row={p.id} data-members={p.id}>
              {first && <h3 className="border-y border-[#64748B]/35 bg-[#19283D] px-4 py-2.5 text-xs font-bold tracking-wider text-[#B6C2D4] uppercase first:border-t-0">{heading}</h3>}
              {placementHonor || placementExec ? (
                <ExclusivePlacementRow
                  p={p}
                  to={leaguePath('/players/' + p.id)}
                  isMe={me === p}
                  entry={placementHonor ?? { podium: null, streak: null }}
                  executionerStage={placementExec?.stage}
                  executionerCount={placementExec?.count}
                />
              ) : (
                <Link to={leaguePath('/players/' + p.id)} className={'ds-interactive group flex min-h-14 items-center gap-3 border-b border-[#2B3D58] px-4 py-3 text-sm hover:bg-[#19283D] ' + (me === p ? 'bg-[#34D399]/14 shadow-[inset_4px_0_0_#34D399]' : '')}>
                  <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-dashed border-[#64748B] bg-[#0B1422] font-bold text-[#B6C2D4]">{inactive ? '–' : '?'}</span>
                  <PlayerAvatar name={p.name} avatarUrl={p.avatarUrl} size="sm" tone="dark" />
                  <span className={'flex min-w-0 flex-1 items-center gap-1.5 font-bold ' + (inactive ? 'text-[#B6C2D4]' : 'text-[#F8FAFC] group-hover:text-[#34D399]')}><span className="truncate">{p.name}</span><RankedStreak ranked={p.ranked} /></span>
                  {!inactive && <span className="text-xs font-semibold text-[#B6C2D4]">{copy('Placement', 'Phân hạng')} {p.ranked?.placements?.length ?? 0}/{PLACEMENTS}</span>}
                  <svg aria-hidden="true" className="size-4 shrink-0 text-[#B6C2D4] group-hover:text-[#34D399]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.25}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
              )}
            </div>
          }
          const honor = honors?.byPlayerId?.[p.id]
          const executioner = honors?.executioner && honors.executioner.playerId === p.id ? honors.executioner : undefined
          if (honor || executioner) {
            return (
              <ExclusiveRankedRow
                key={p.id}
                p={p}
                to={leaguePath('/players/' + p.id)}
                isMe={me === p}
                entry={honor ?? { podium: null, streak: null }}
                executionerStage={executioner?.stage}
                executionerCount={executioner?.count}
              />
            )
          }
          const s = p.ranked!
          return (
            <Link
              key={p.id}
              data-scroll-row={p.id}
              data-members={p.id}
              to={leaguePath('/players/' + p.id)}
              className={'ds-interactive group flex min-h-14 items-center gap-2 min-[420px]:gap-3 border-b border-[#2B3D58] px-3 py-3 text-sm tabular-nums last:border-0 hover:bg-[#19283D] ' + (me === p ? 'bg-[#34D399]/14 shadow-[inset_4px_0_0_#34D399]' : '')}
            >
              <div className="w-7 shrink-0 text-center font-extrabold text-[#F8FAFC]">
                {p.rank ?? '—'}
                {s.movement !== 0 && <div className={'text-xs font-bold ' + (s.movement > 0 ? 'text-[#34D399]' : 'text-[#F87171]')}>{s.movement > 0 ? '↑' : '↓'}{Math.abs(s.movement)}</div>}
              </div>
              {p.rank !== null && <RankedBadge className="w-11 min-[420px]:w-14" score={s.rp} />}
              <PlayerAvatar name={p.name} avatarUrl={p.avatarUrl} size="md" tone="dark" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 font-bold text-[#F8FAFC] group-hover:text-[#34D399]">
                  <span className="truncate">{p.name}</span>
                  <RankedStreak ranked={s} />
                </div>
                {p.title && <PlayerTitleBadge title={p.title} tone="dark" />}
                <span className="text-xs font-bold" style={{ color: finishes[division(s.rp).index]![0] }}>{division(s.rp, lang).label}</span>
                {!p.provisional && <span className="text-xs text-[#B6C2D4]"> · {t('rankings.ratedMatches', { count: p.matchesPlayed })}</span>}
              </div>
              <svg aria-hidden="true" className="size-4 shrink-0 text-[#B6C2D4] group-hover:text-[#34D399]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.25}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </Link>
          )
        })}
      </div>
    )}
  </>
}
