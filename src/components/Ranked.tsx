import { RankedStreak } from './RankedStreak'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useMyPlayerAccount } from '../hooks/useBets'
import { useLeague } from '../context/LeagueContext'
import { CLIMB_SCORING, CONVERGENCE_SCORING, division, hasRank, PLACEMENTS, type Ranked } from '../lib/ranked'
import {
  getExecutionerTheme,
  getExclusiveHonorTheme,
  selectPodiumRows,
  visibleBettingHonor,
  type HonorStage,
  type PlayerHonorEntry,
  type RankingHonors,
} from '../lib/rankingHonors'
import type { PlayerRankingRow, PlayerProfile } from '../types'
import { PlayerTitleBadge } from './PlayerTitleBadge'
import { PlayerAvatar } from './PlayerAvatar'
import { RankingPodium } from './RankingPodium'
import { RatingHistoryChart } from './RatingHistoryChart'
import {
  ExclusiveHairlineFrame,
  ExclusiveHonorTags,
  ExclusiveRankMedallion,
  ExclusiveShaderBackdrop,
} from './ExclusiveHonorFx'

import { RankCrest, RankedBadge, finishes } from './RankCrest'
const signed = (n:number) => n > 0 ? '+' + n : String(n)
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
      <span>{copy('Last tournament finish','Kết quả cuối giải gần nhất')} · {division(f.score, lang).label} · {f.score} RP ({signed(f.change)})</span>
      {f.record && <strong className="block">{copy('New personal best','Kỷ lục cá nhân mới')}</strong>}
    </> : <>{placementResult}<span>{division(score, lang).label} · {score} RP</span></>}
  </div>
  return <>
    <div className={'mt-4 rounded-xl border border-emerald-400/35 bg-emerald-950/65 p-3 text-sm text-emerald-100 ' + (f?.promotion || f?.record ? 'rank-rise' : '')}>{result}</div>
    {major && <dialog aria-label={title} ref={dialog} className="m-auto h-dvh max-h-none w-screen max-w-none bg-[#070a12] text-center text-white backdrop:bg-[#070a12]">
      <div className="rank-rise flex h-full flex-col items-center justify-center gap-6 p-5">
        <p className="text-sm font-bold tracking-[.2em] text-emerald-300 uppercase">{title}</p>
        <Badge className="w-52 drop-shadow-xl" score={score}/><h2 className="text-4xl font-black">{division(score, lang).label}</h2>
        {revealed ? <div>{placementResult}{score} RP</div> : result}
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
    {s.best!=null && <p className="mt-3 border-t border-white/15 pt-3 text-xs">{copy('Personal best','Kỷ lục cá nhân')} · {division(s.best, lang).label} · {s.best} RP</p>}
  </section>
}

export function Progress({s,name,avatarUrl,personal,Badge=RankCrest}:{s:Ranked;name:string;avatarUrl?:string|null;personal?:string;Badge?:typeof RankCrest}) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const copy = useCopy()
  if (!hasRank(s)) return <Placements s={s} name={name} avatarUrl={avatarUrl}/>
  const live = division(s.rp, lang)
  const target = division(live.next, lang)
  const next = target.label === live.label ? live.next + ' RP' : target.label
  const peak = (n?:number) => n == null ? '—' : division(n, lang).label + ' · ' + n + ' RP'
  const [rim,,stone,shadow] = finishes[live.index]!
  const season = s.periods?.at(-1)
  const ended = season?.ended_at
  const progress = live.span + live.rp - live.next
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
        <p className="mt-1 text-sm font-bold tabular-nums min-[430px]:hidden">{live.rp} RP</p>
      </div>
      <strong className="hidden text-2xl font-black tracking-tight tabular-nums min-[430px]:block">{live.rp} <span className="text-xs font-bold tracking-wider" style={{color:rim}}>RP</span></strong>
    </div>
    {!ended && <>
      <div className="mt-3 flex items-center justify-between gap-2 text-sm font-semibold">
        <span>{live.next-live.rp} RP → {next}</span>
        <span className="text-xs tabular-nums text-slate-300">{progress} / {live.span}</span>
      </div>
      <div role="progressbar" aria-label={next} aria-valuemin={0} aria-valuemax={live.span} aria-valuenow={progress}
        className="mt-2 h-2 overflow-hidden rounded-full bg-white/15">
        <div className="h-full rounded-full" style={{width:(progress/live.span)*100+'%',background:'linear-gradient(90deg,'+stone+','+rim+')',boxShadow:'0 0 12px '+stone}}/>
      </div>
      {season?.scoring_version === CLIMB_SCORING && s.climbBoost && (
        <p className="mt-2 inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/12 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
          <span aria-hidden="true" className="inline-block size-1.5 shrink-0 rounded-full bg-emerald-400" />
          <span>{copy('Climb boost active · Extra RP while climbing back', 'Đang tăng tốc leo hạng · Cộng thêm RP khi leo lại hạng')}</span>
        </p>
      )}
      {season?.scoring_version !== CONVERGENCE_SCORING && season?.scoring_version !== CLIMB_SCORING && <p className="mt-2 text-xs text-slate-300">{s.wins<10 ? copy('Recovery wins','Trận thắng hồi phục')+' '+s.wins+'/10 · +10 RP '+copy('per win','mỗi trận thắng') : '1.5× RP'}</p>}
    </>}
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
      ref={rowRef}
      to={to}
      data-podium-honor={entry.podium?.kind}
      data-giant-slayer-honor={entry.giantSlayer?.stage}
      data-frostbite-honor={entry.frostbite?.stage}
      data-executioner-honor={executionerStage}
      data-streak-honor={entry.streak?.stage}
      data-betting-honor={visibleBettingHonor(entry)?.stage}
      className={`relative isolate flex items-center gap-1.5 overflow-hidden border-b border-black/80 bg-[#090b10] px-2.5 text-sm tabular-nums last:border-0 min-[420px]:gap-3 min-[420px]:px-3.5 ${theme.padYClass}`}
      style={
        {
          backgroundColor: '#090b10',
          backgroundImage: theme.fallbackBg,
          '--gleam-dur': theme.gleamDur,
          ...(isMe ? { boxShadow: 'inset 3px 0 0 #10b981' } : {}),
        } as CSSProperties
      }
    >
      <ExclusiveShaderBackdrop entry={entry} executionerStage={executionerStage} />
      <ExclusiveHairlineFrame theme={theme} />

      <div
        className={`font-serif-crest relative z-20 w-6 shrink-0 text-center drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] ${theme.rankTextClass}`}
        style={{ color: theme.rankTint }}
      >
        {p.rank ?? '—'}
        {s.movement !== 0 && (
          <div className="font-sans text-xs font-semibold" style={{ color: theme.trimAccent }}>
            {s.movement > 0 ? '↑' : '↓'}
            {Math.abs(s.movement)}
          </div>
        )}
      </div>

      {p.rank !== null && (
        <div
          className="relative z-20 flex shrink-0 items-center justify-center"
        >
          <span className={`inline-flex ${theme.crestClass}`} style={theme.crestStyle}>
            <RankedBadge className={theme.crestSizeClass} score={s.rp} />
          </span>
        </div>
      )}

      <PlayerAvatar name={p.name} avatarUrl={p.avatarUrl} size="md" tone="dark" className="relative z-20" />

      <div className="relative z-20 min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`truncate drop-shadow-[0_1px_5px_rgba(0,0,0,0.98)] ${theme.nameTextClass}`}
          >
            {p.name}
          </span>
          <RankedStreak ranked={p.ranked} />
        </div>
        {p.title && <PlayerTitleBadge title={p.title} tone="dark" />}
        <div>
          <span
            className="text-xs font-bold drop-shadow-[0_1px_4px_rgba(0,0,0,0.98)]"
            style={{ color: rimColor }}
          >
            {div.label}
          </span>
          {!p.provisional && (
            <span className="text-xs text-[#b8b6c4] drop-shadow-[0_1px_4px_rgba(0,0,0,0.98)]">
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
      ref={rowRef}
      to={to}
      data-podium-honor={entry.podium?.kind}
      data-giant-slayer-honor={entry.giantSlayer?.stage}
      data-frostbite-honor={entry.frostbite?.stage}
      data-executioner-honor={executionerStage}
      data-streak-honor={entry.streak?.stage}
      data-betting-honor={visibleBettingHonor(entry)?.stage}
      className={`relative isolate flex items-center gap-3 overflow-hidden border-b border-black/80 bg-[#090b10] px-4 text-sm last:border-0 ${theme.padYClass}`}
      style={
        {
          backgroundColor: '#090b10',
          backgroundImage: theme.fallbackBg,
          '--gleam-dur': theme.gleamDur,
          ...(isMe ? { boxShadow: 'inset 3px 0 0 #10b981' } : {}),
        } as CSSProperties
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
            className={`truncate drop-shadow-[0_1px_5px_rgba(0,0,0,0.98)] ${theme.nameTextClass}`}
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
        className="relative z-20 shrink-0 text-xs font-semibold drop-shadow-[0_1px_4px_rgba(0,0,0,0.98)]"
        style={{ color: theme.deltaTint }}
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
      <summary className="cursor-pointer py-3 font-semibold text-slate-100 hover:text-white">{copy('How rank points work','Cách tính điểm xếp hạng')}</summary>
      <p className="pb-3">{copy('Your rank unlocks after five rated matches each season. RP and rank tier update after every rated result.', 'Hạng được công bố sau 5 trận tính điểm mỗi mùa. Điểm RP và bậc hạng cập nhật sau mỗi trận tính điểm.')}</p>
      {season?.scoring_version === CLIMB_SCORING
        ? <p className="pb-3">{copy('Each season resets with soft-compressed openings below your matchmaking skill so the ladder can genuinely reshuffle. Your 5 placement matches award 3× RP on wins (standard loss on defeats). Afterward, matches count 2× with an extra Climb Boost while you climb back toward your skill — and no penalty when you break past it. Winning 3+ matches in a row adds +4 to +12 bonus RP, shown by glowing arrows beside your name.', 'Mỗi mùa mở đầu bằng mức RP được nén nhẹ và thấp hơn trình độ ghép trận để bảng xếp hạng thực sự xoay chuyển. Trong 5 trận phân hạng, trận thắng được nhân 3 RP (trận thua tính như bình thường). Sau đó, mỗi trận tính 2× RP kèm Tăng tốc leo hạng khi bạn leo lại về đúng trình độ — và không bị kéo xuống khi vượt lên trên. Thắng liên tiếp từ 3 trận trở lên nhận thêm +4 đến +12 RP, hiển thị bằng mũi tên phát sáng bên cạnh tên.')}</p>
        : season?.scoring_version === CONVERGENCE_SCORING
          ? <p className="pb-3">{copy('RP gains and losses adjust as your rank approaches your estimated skill. Winning consecutive matches earns additional RP, indicated by glowing arrows beside your name.', 'Mức tăng và giảm RP thay đổi khi hạng của bạn tiến gần đến trình độ ước tính. Thắng liên tiếp giúp bạn nhận thêm RP, với mũi tên phát sáng bên cạnh tên.')}</p>
          : <p className="pb-3">{copy('The league administrator opens and closes each season. Your opening score is 100 RP below your matchmaking rating. Your first 10 rated wins each add 10 bonus RP. From the next game, gains and losses count 1.5×.', 'Quản trị viên mở và kết thúc từng mùa. Điểm đầu mùa thấp hơn điểm ghép trận 100 RP. Mỗi trận thắng trong 10 trận thắng đầu tiên được cộng thêm 10 RP. Từ trận tiếp theo, điểm tăng và giảm đều được nhân 1,5.')}</p>}
      <p className="pb-3">{copy('Only tournament finishes set records. Bronze through Diamond have four divisions each, from IV to I, 50 RP apart.', 'Chỉ kết quả cuối giải mới xác lập kỷ lục. Từ Đồng đến Kim Cương, mỗi bậc có bốn hạng từ IV đến I, cách nhau 50 RP.')}</p>
      <dl className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-x-3 pb-4 text-xs text-slate-200">{[750,800,1000,1200,1400,1600,1800,2000,2100,2200].map(n=><div key={n} className="flex items-center justify-between gap-1 border-b border-slate-800 py-1"><dt className="flex items-center gap-1.5 font-bold"><RankedBadge className="w-10" score={n}/>{division(n, lang).name}</dt><dd className="tabular-nums text-slate-400">{n===750?'<800':n+'+'}</dd></div>)}</dl>
    </details>
    <p className="mb-3 text-xs text-slate-400">{season?.ended_at ? copy('Final standings','Kết quả cuối mùa') : copy('Live standings','Bảng trực tiếp')}</p>
    <RankingPodium rows={podiumRows} mode="ranked" honors={honors} meId={me?.id} playerPath={id => leaguePath('/players/' + id)} />
    {listRows.length > 0 && (
      <div className="overflow-hidden rounded-xl border border-slate-700/75 bg-[#0b111e] text-slate-100 shadow-lg">
        {listRows.map((p,i)=>{
          if (p.provisional || p.status==='inactive') {
            const inactive=p.status==='inactive'
            const heading=inactive?copy('Inactive','Tạm nghỉ'):copy('Unranked','Chưa xếp hạng')
            const last=listRows[i-1]
            const first=!last || last.status!==p.status || (!inactive && !last.provisional)
            const placementHonor = !inactive ? honors?.byPlayerId[p.id] : undefined
            const placementExec = !inactive && honors?.executioner?.playerId === p.id ? honors.executioner : undefined
            return <div key={p.id}>
              {first && <h3 className="border-y border-slate-800 bg-slate-900/90 px-4 py-2 text-xs font-bold tracking-wider text-slate-400 uppercase first:border-t-0">{heading}</h3>}
              {placementHonor || placementExec ? (
                <ExclusivePlacementRow
                  p={p}
                  to={leaguePath('/players/'+p.id)}
                  isMe={me===p}
                  entry={placementHonor ?? { podium: null, streak: null }}
                  executionerStage={placementExec?.stage}
                  executionerCount={placementExec?.count}
                />
              ) : (
                <Link to={leaguePath('/players/'+p.id)} className={'flex items-center gap-3 border-b border-slate-800/80 px-4 py-3 text-sm transition-colors hover:bg-slate-800/50 '+(me===p?'bg-emerald-500/12 shadow-[inset_3px_0_0_#10b981]':'')}>
                  <span className="grid size-8 shrink-0 place-items-center rounded-full border border-dashed border-slate-600 bg-slate-900/80 font-bold text-slate-400">{inactive?'–':'?'}</span>
                  <PlayerAvatar name={p.name} avatarUrl={p.avatarUrl} size="sm" tone="dark" />
                  <span className={'flex min-w-0 flex-1 items-center gap-1.5 font-bold '+(inactive?'text-slate-400':'text-slate-100')}><span className="truncate">{p.name}</span><RankedStreak ranked={p.ranked} /></span>
                  {!inactive && <span className="text-xs font-semibold text-slate-400">{copy('Placement','Phân hạng')} {p.ranked?.placements?.length ?? 0}/{PLACEMENTS}</span>}
                </Link>
              )}
            </div>
          }
          const honor = honors?.byPlayerId[p.id]
          const executioner = honors?.executioner?.playerId === p.id ? honors.executioner : undefined
          if (honor || executioner) {
            return (
              <ExclusiveRankedRow
                key={p.id}
                p={p}
                to={leaguePath('/players/'+p.id)}
                isMe={me===p}
                entry={honor ?? { podium: null, streak: null }}
                executionerStage={executioner?.stage}
                executionerCount={executioner?.count}
              />
            )
          }
          const s=p.ranked!
          return <Link key={p.id} to={leaguePath('/players/'+p.id)} className={'flex items-center gap-1.5 min-[420px]:gap-3 border-b border-slate-800/80 px-2 min-[420px]:px-3 py-3 text-sm tabular-nums transition-colors last:border-0 hover:bg-slate-800/55 '+(me===p?'bg-emerald-500/12 shadow-[inset_3px_0_0_#10b981]':'')}>
            <div className="w-6 shrink-0 text-center font-bold text-slate-400">{p.rank ?? '—'}{s.movement!==0 && <div className={'text-xs '+(s.movement>0?'text-emerald-400':'text-rose-400')}>{s.movement>0?'↑':'↓'}{Math.abs(s.movement)}</div>}</div>
            {p.rank !== null && <RankedBadge className="w-11 min-[420px]:w-14" score={s.rp}/>}
            <PlayerAvatar name={p.name} avatarUrl={p.avatarUrl} size="md" tone="dark" />
            <div className="min-w-0 flex-1"><div className="flex items-center gap-1.5 font-bold text-slate-100"><span className="truncate">{p.name}</span><RankedStreak ranked={s} /></div>
              {p.title && <PlayerTitleBadge title={p.title} tone="dark" />}
              <span className="text-xs font-bold" style={{color:finishes[division(s.rp).index]![0]}}>{division(s.rp, lang).label}</span>
              {!p.provisional && <span className="text-xs text-slate-400"> · {t('rankings.ratedMatches',{count:p.matchesPlayed})}</span>}</div>
          </Link>
        })}
      </div>
    )}
  </>
}

export function RankChart({profile}:{profile:PlayerProfile}) {
  const [selected,setSelected] = useState<number>()
  const copy = useCopy()
  const s=profile.ranked!
  const seasons=Object.keys(s.openings).reverse().map(Number).filter(n=>n!==s.q || hasRank(s))
  const q=selected && seasons.includes(selected) ? selected : seasons[0]
  if (!q) return <p className="text-sm text-slate-400">{copy('History unlocks after placement.','Lịch sử sẽ hiển thị sau khi phân hạng.')}</p>
  const date=(time:number)=>new Date(time).toLocaleDateString(undefined,{timeZone:'Asia/Bangkok',day:'numeric',month:'short',year:'numeric'})
  return <>
    <select aria-label={copy('Ranked season','Mùa xếp hạng')} className="mb-3 max-w-full rounded-lg border border-slate-700 bg-[#070a12] p-2 text-sm text-slate-100" value={q} onChange={e=>setSelected(Number(e.target.value))}>
      {seasons.map(n=>{
        const period=s.periods?.find(p=>p.number===n)
        return <option key={n} value={n}>{copy('Ranked season','Mùa xếp hạng')} {n}{period && ' · '+date(Date.parse(period.started_at))+' – '+(period.ended_at ? date(Date.parse(period.ended_at)) : copy('Live','Đang diễn ra'))}</option>
      })}
    </select>
    <RatingHistoryChart key={q} points={profile.history.filter(p=>p.rankedQuarter===q)}/>
  </>
}
