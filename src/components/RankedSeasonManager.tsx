import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { fetchPlayerPool, fetchPlayerRankings } from '../lib/api'
import { fetchRatingRevision } from '../lib/ratingRepository'
import { supabase } from '../lib/supabase'
import { climbOpening, division } from '../lib/ranked'
import { confirmSeason, preview, readSeasons, snapshot, type Decision } from '../lib/rankedSeasons'
import type { PlayerRankingRow } from '../types'

export function RankedSeasonManager({playing}:{playing:boolean}) {
  const {league}=useLeague()
  const {i18n}=useTranslation()
  const copy=(en:string,vi:string)=>i18n.language.startsWith('vi')?vi:en
  const id=league.id
  const client=useQueryClient()
  const seasons=useQuery({queryKey:['ranked-seasons',id],queryFn:()=>readSeasons(id),refetchInterval:30000})
  const latest=seasons.data?.at(-1)
  const closing=!!latest && !latest.ended_at
  const number=(latest?.number ?? 0)+(closing?0:1)
  const [decision,setDecision]=useState<Decision>()
  const [names,setNames]=useState<Record<string,string>>({})
  const review=useMutation({mutationFn:async()=>{
    const revision=await fetchRatingRevision(supabase,id)
    const pool=await fetchPlayerPool(id)
    const final=closing?snapshot(await fetchPlayerRankings(id)):null
    setNames(Object.fromEntries(pool.map(p=>[p.id,p.name])))
    setDecision({number,revision,final,openings:Object.fromEntries(pool.map(p=>[p.id,climbOpening(p.rating)]))})
  }})
  const save=useMutation({mutationFn:async(d:Decision)=>{
    if (preview && d.revision!==await fetchRatingRevision(supabase,id)) throw new Error(copy('Results changed. Review again.','Kết quả đã thay đổi. Hãy xem lại.'))
    await confirmSeason(id,d)
  },onSuccess:async()=>{
    setDecision(undefined)
    await Promise.all(['ranked-seasons','player-rankings','player-profile','season-recap'].map(key=>client.invalidateQueries({queryKey:[key]})))
  }})
  const date=(value:string)=>new Date(value).toLocaleDateString(i18n.language,{timeZone:'Asia/Bangkok',dateStyle:'medium'})
  const label=copy('Ranked Season','Mùa xếp hạng')
  const action=closing?copy('End','Kết thúc'):copy('Start','Bắt đầu')
  const rows=(list:PlayerRankingRow[])=>list.map(p=><li key={p.id} className="flex justify-between gap-2 py-1">
    <span>{p.rank ? '#'+p.rank : '—'} {p.name}</span><span>{p.provisional ? copy('Unranked','Chưa xếp hạng') : division(p.rating, i18n.language).label+' · '+Math.round(p.rating)+' RP'}</span>
  </li>)
  const error=seasons.error ?? review.error ?? save.error
  const busy=review.isPending || save.isPending
  const button='min-h-11 rounded-lg bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-500 disabled:opacity-50'
  return <section className="mb-5 space-y-3 rounded-2xl border border-slate-700/80 bg-[#0b111e] p-5 text-sm text-slate-200 shadow-md">
    <h2 className="text-lg font-bold text-white">{label} {number} · {closing?copy('Active','Đang diễn ra'):copy('Not started','Chưa bắt đầu')}</h2>
    {preview && <p className="rounded-lg border border-amber-400/35 bg-amber-950/45 p-2 text-amber-200">{copy('Local preview · Season controls affect this browser only. Tournament edits still use the shared database.','Xem thử · Mùa xếp hạng chỉ lưu trên trình duyệt này. Thay đổi giải đấu vẫn dùng dữ liệu chung.')}</p>}
    {closing && <p className="text-emerald-300">{copy('Started','Bắt đầu')} {date(latest.started_at)}</p>}
    <p className="text-slate-400">{copy('Three months is a suggestion. Only an admin can start or end a ranked season.','Ba tháng là thời lượng gợi ý. Chỉ quản trị viên có thể bắt đầu hoặc kết thúc mùa.')}</p>
    {playing && <p className="text-amber-300">{copy('Finish the current tournament first.','Hãy hoàn tất giải đấu hiện tại trước.')}</p>}
    {error && <p role="alert" className="text-rose-400">{error.message}</p>}
    {decision && decision.number===number && !!decision.final===closing ? <>
      <p className="font-semibold text-white">{closing?copy('Save these final standings permanently?','Chốt vĩnh viễn bảng xếp hạng này?'):copy('Review opening RP. Matchmaking skill and past records stay intact.','Xem trước RP đầu mùa. Kỹ năng ghép trận và kỷ lục cũ được giữ nguyên.')}</p>
      <ul className="max-h-60 divide-y divide-slate-800 overflow-y-auto pr-2 tabular-nums">{decision.final?rows(decision.final):Object.entries(decision.openings).sort((a,b)=>b[1]-a[1]).map(([player,rp])=>
        <li key={player} className="flex justify-between gap-2 py-1"><span>{names[player]}</span><span className="text-emerald-300">{division(rp, i18n.language).label} · {Math.round(rp)} RP</span></li>)}</ul>
      <button className={button} disabled={busy || playing} onClick={()=>save.mutate(decision)}>{copy('Confirm','Xác nhận')} · {action} {label} {number}</button>
      <button className="ml-3 min-h-11 px-3 text-slate-300 hover:text-white" disabled={busy} onClick={()=>{setDecision(undefined); save.reset()}}>{copy('Cancel','Hủy')}</button>
    </>:<button className={button} disabled={!seasons.data || busy || playing} onClick={()=>review.mutate()}>{action} {label} {number}</button>}
    {seasons.data?.slice().reverse().map(s=>s.final_rows && <details key={s.number}>
      <summary className="cursor-pointer py-2 font-semibold text-emerald-300">{label} {s.number} · {date(s.started_at)} – {date(s.ended_at!)}</summary>
      <ol className="divide-y divide-slate-800">{rows(s.final_rows)}</ol>
    </details>)}
  </section>
}
