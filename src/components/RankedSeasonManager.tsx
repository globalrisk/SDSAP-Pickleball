import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useLeague } from '../context/LeagueContext'
import { fetchPlayerPool, fetchPlayerRankings } from '../lib/api'
import { fetchGlobalRatingRevision, fetchRatingRevision } from '../lib/ratingRepository'
import { supabase } from '../lib/supabase'
import { balancedOpening, division } from '../lib/ranked'
import { confirmSeason, preview, readSeasons, snapshot, type Decision } from '../lib/rankedSeasons'
import type { PlayerRankingRow } from '../types'
import { Button, Card } from './ui'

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
    const [revision, globalRevision, pool] = await Promise.all([
      fetchRatingRevision(supabase,id),
      closing ? fetchGlobalRatingRevision(supabase) : Promise.resolve(undefined),
      fetchPlayerPool(id),
    ])
    const final=closing?snapshot(await fetchPlayerRankings(league)):null
    setNames(Object.fromEntries(pool.map(p=>[p.id,p.name])))
    setDecision({number,revision,globalRevision,final,openings:Object.fromEntries(pool.map(p=>[p.id,balancedOpening(p.rating)]))})
  }})
  const save=useMutation({mutationFn:async(d:Decision)=>{
    if (preview && (
      d.revision!==await fetchRatingRevision(supabase,id)
      || (d.globalRevision != null && d.globalRevision !== await fetchGlobalRatingRevision(supabase))
    )) throw new Error(copy('Results changed. Review again.','Kết quả đã thay đổi. Hãy xem lại.'))
    await confirmSeason(id,d)
  },onSuccess:async()=>{
    setDecision(undefined)
    await Promise.all(['ranked-seasons','player-rankings','player-profile'].map(key=>client.invalidateQueries({queryKey:[key]})))
  }})
  const date=(value:string)=>new Date(value).toLocaleDateString(i18n.language,{timeZone:'Asia/Bangkok',dateStyle:'medium'})
  const label=copy('Ranked Season','Mùa xếp hạng')
  const action=closing?copy('End','Kết thúc'):copy('Start','Bắt đầu')
  const rows=(list:PlayerRankingRow[])=>list.map(p=><li key={p.id} className="flex justify-between gap-2 py-1.5">
    <span>{p.rank ? '#'+p.rank : '—'} {p.name}</span><span>{p.provisional ? copy('Unranked','Chưa xếp hạng') : division(p.rating, i18n.language).label}</span>
  </li>)
  const error=seasons.error ?? review.error ?? save.error
  const busy=review.isPending || save.isPending
  return <Card as="section" className="mb-6 space-y-3 text-sm text-[#F8FAFC]">
    <h2 className="ds-section-title text-[#F8FAFC]">{label} {number} · {closing?copy('Active','Đang diễn ra'):copy('Not started','Chưa bắt đầu')}</h2>
    {preview && <p className="rounded-xl border border-amber-400/40 bg-[#221D15] p-3 text-amber-100">{copy('Local preview · Season controls affect this browser only. Tournament edits still use the shared database.','Xem thử · Mùa xếp hạng chỉ lưu trên trình duyệt này. Thay đổi giải đấu vẫn dùng dữ liệu chung.')}</p>}
    {closing && <p className="font-semibold text-[#34D399]">{copy('Started','Bắt đầu')} {date(latest.started_at)}</p>}
    <p className="text-[#B6C2D4]">{copy('Three months is a suggestion. Only an admin can start or end a ranked season.','Ba tháng là thời lượng gợi ý. Chỉ quản trị viên có thể bắt đầu hoặc kết thúc mùa.')}</p>
    {playing && <p className="font-medium text-amber-200">{copy('Finish the current tournament first.','Hãy hoàn tất giải đấu hiện tại trước.')}</p>}
    {error && <p role="alert" className="font-medium text-[#FCA5A5]">{error.message}</p>}
    {decision && decision.number===number && !!decision.final===closing ? <>
      <p className="font-semibold text-[#F8FAFC]">{closing?copy('Save these final standings permanently?','Chốt vĩnh viễn bảng xếp hạng này?'):copy('Review starting tiers','Xem trước bậc đầu mùa')}</p>
      <ul className="max-h-60 divide-y divide-[#2B3D58] overflow-y-auto rounded-xl border border-[#2B3D58] bg-[#0B1422] px-3 py-1 tabular-nums">{decision.final?rows(decision.final):Object.entries(decision.openings).sort((a,b)=>b[1]-a[1]).map(([player,rp])=>
        <li key={player} className="flex justify-between gap-2 py-1.5"><span>{names[player]}</span><span className="font-semibold text-[#34D399]">{division(rp, i18n.language).label}</span></li>)}</ul>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button type="button" variant="primary" size="lg" disabled={busy || playing} onClick={()=>save.mutate(decision)}>{copy('Confirm','Xác nhận')} · {action} {label} {number}</Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={()=>{setDecision(undefined); save.reset()}}>{copy('Cancel','Hủy')}</Button>
      </div>
    </>:<Button type="button" variant="primary" size="lg" disabled={!seasons.data || busy || playing} onClick={()=>review.mutate()}>{action} {label} {number}</Button>}
    {seasons.data?.slice().reverse().map(s=>s.final_rows && <details key={s.number} className="border-t border-[#2B3D58] pt-2">
      <summary className="min-h-11 cursor-pointer content-center font-semibold text-[#34D399]">{label} {s.number} · {date(s.started_at)} – {date(s.ended_at!)}</summary>
      <ol className="divide-y divide-[#2B3D58]">{rows(s.final_rows)}</ol>
    </details>)}
  </Card>
}
