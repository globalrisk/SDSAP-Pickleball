import { expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { LiveBoard } from './Ranked'
import { RankedBadge } from './RankCrest'
import { ladder } from '../lib/ranked'
import { rankedHistory } from '../lib/rankedHistory'
import type { RatingHistoryPoint } from '../types'

vi.mock('../lib/supabase',()=>({supabase:{}}))
const account=vi.hoisted(()=>({playerId:''}))
vi.mock('../hooks/useBets',()=>({useMyPlayerAccount:()=>({data:account})}))
vi.mock('../context/LeagueContext',()=>({useLeague:()=>({leaguePath:(path:string)=>path})}))
vi.mock('react-i18next',()=>({useTranslation:()=>({
  i18n:{language:'en'},
  t:(key:string, params?: { remaining: number; rank: string }) => key === 'rankings.progress.toNextRank'
    ? `${params?.remaining} RP to ${params?.rank}`
    : key,
})}))
const player = {id:'p',name:'Mai',status:'active' as const,initial_rating:1596,rating:1643,rating_deviation:80,volatility:0,created_at:''}
const entries = Array.from({length:5},(_,i)=>({match_id:'old'+i,pool_player_id:'p',rating:1596}))
const rows = ladder([player],[...entries,{match_id:'live',pool_player_id:'p',rating:1643}],
  [...entries.map(e=>({id:e.match_id,quarter:1,finished:true,winners:[],event:'opening'})),
    {id:'live',quarter:1,finished:false,winners:['p'],event:'event'}],1)
const render = ()=>renderToStaticMarkup(<MemoryRouter><LiveBoard rows={rows}/></MemoryRouter>)
it('shows the current tier publicly while keeping RP in personal progress only',()=>{
  account.playerId=''
  const publicView=render()
  expect(publicView).toContain('Gold I')
  expect(publicView).not.toContain('rankings.ratedMatches')
  expect(publicView).not.toContain('Silver I')
  expect(publicView).not.toContain('1553 RP')
  expect(publicView).not.toContain('Projected')
  expect(publicView).not.toContain('1643')
  account.playerId='p'
  const personal=render()
  expect(personal).not.toContain('Projected')
  expect(personal).toContain('Gold I')
  expect(personal).toContain('47 RP to Platinum IV')
  expect(personal).toContain('3 / 50 RP')
  expect(personal).not.toContain('1553 RP')
  expect(personal).toContain('Personal best')
})
it('reveals the tier and next-rank progress after match five in an ongoing tournament',()=>{
  account.playerId='p'
  const games=entries.map(e=>({id:e.match_id,quarter:1,finished:false,winners:['p'],event:'opening'}))
  const pending=ladder([player],entries.slice(0,4),games.slice(0,4),1)
  const markup=renderToStaticMarkup(<MemoryRouter><LiveBoard rows={pending}/></MemoryRouter>)
  expect(markup).toContain('4/5')
  expect(markup).not.toContain('1536 RP')
  expect(rankedHistory(pending[0]!.ranked!,[{matchId:'old1',rating:1596} as RatingHistoryPoint])[0]).toMatchObject({legacy:true,rating:0})
  const placed=ladder([player],entries,games,1)
  const result=renderToStaticMarkup(<MemoryRouter><LiveBoard rows={placed}/></MemoryRouter>)
  expect(result).toContain('Rank revealed')
  expect(result).toContain('Gold II')
  expect(result).toContain('4 RP to Gold I')
  expect(result).not.toContain('1546 RP')
  expect(rankedHistory(placed[0]!.ranked!,[{matchId:'old4',rating:1596} as RatingHistoryPoint]).at(-1)).toMatchObject({legacy:false,rating:1546})
})
it('preserves historical results for internal rank calculations',()=>{
  const ranked=rows[0]!.ranked!
  const raw=['legacy','live'].map((matchId,i)=>({id:matchId,matchId,result:'W',rating:1643,sequence:i+1})) as RatingHistoryPoint[]
  const history=rankedHistory(ranked,raw)
  expect(history[0]).toMatchObject({legacy:true,result:'W'})
  expect(history.map(p=>p.rating)).toEqual([0,1496,1553])
})

it('shows convergence guidance and uses rounded RP totals for match history', () => {
  account.playerId = 'p'
  const row = rows[0]!
  const period = { number: 1, started_at: '2027-01-01', ended_at: null, scoring_version: 'convergence' as const }
  const ranked = {
    ...row.ranked!, periods: [period], rp: 1553.6, openings: { 1: 1496.4 },
    points: { ...row.ranked!.points, live: { q: 1, rp: 1553.6, delta: 57.2 } },
  }
  const html = renderToStaticMarkup(<MemoryRouter><LiveBoard rows={[{ ...row, ranked }]}/></MemoryRouter>)
  expect(html).toContain('Rank progression adjusts')
  expect(html).toContain('46 RP to Platinum IV')
  expect(html).not.toContain('1554 RP')
  expect(html).not.toContain('Recovery wins')
  expect(html).not.toContain('1.5× RP')
  const raw = [{ id: 'live', matchId: 'live', result: 'W', sequence: 1 }] as RatingHistoryPoint[]
  expect(rankedHistory(ranked, raw).map(point => point.rating)).toEqual([1496, 1554])
})

it('shows climb and balanced guidance, rounded RP history, and the Climb Boost indicator when active', () => {
  account.playerId = 'p'
  const row = rows[0]!
  for (const version of ['climb', 'balanced'] as const) {
    const period = { number: 1, started_at: '2027-01-01', ended_at: null, scoring_version: version }
    const ranked = {
      ...row.ranked!, periods: [period], rp: 1453.6, openings: { 1: 1396.4 }, climbBoost: true,
      points: { ...row.ranked!.points, live: { q: 1, rp: 1453.6, delta: 57.2 } },
    }
    const activeHtml = renderToStaticMarkup(<MemoryRouter><LiveBoard rows={[{ ...row, ranked }]}/></MemoryRouter>)
    expect(activeHtml).toContain('Each season starts below your estimated matchmaking skill')
    expect(activeHtml).toContain('Climb boost active')
    expect(activeHtml).toContain('46 RP to Gold II')
    expect(activeHtml).not.toContain('1454 RP')
    expect(activeHtml).not.toContain('Recovery wins')
    const raw = [{ id: 'live', matchId: 'live', result: 'W', sequence: 1 }] as RatingHistoryPoint[]
    expect(rankedHistory(ranked, raw).map(point => point.rating)).toEqual([1396, 1454])

    const caughtUpHtml = renderToStaticMarkup(
      <MemoryRouter><LiveBoard rows={[{ ...row, ranked: { ...ranked, climbBoost: false } }]}/></MemoryRouter>,
    )
    expect(caughtUpHtml).not.toContain('Climb boost active')
  }
})

it('uses 50-RP Iron IV-I progression and shows completion for Challenger', () => {
  account.playerId = 'p'
  const row = rows[0]!
  const view = (score: number) => renderToStaticMarkup(
    <MemoryRouter><LiveBoard rows={[{ ...row, ranked: { ...row.ranked!, rp: score } }]}/></MemoryRouter>,
  )
  const ironTwo = view(945)
  expect(ironTwo).toContain('Iron II')
  expect(ironTwo).toContain('5 RP to Iron I')
  expect(ironTwo).toContain('45 / 50 RP')
  expect(ironTwo).not.toContain('1000 RP')
  const ironOne = view(980)
  expect(ironOne).toContain('Iron I')
  expect(ironOne).toContain('20 RP to Bronze IV')
  expect(ironOne).toContain('30 / 50 RP')
  const highest = view(2450)
  expect(highest).toContain('rankings.progress.highestRank')
  expect(highest).not.toContain('role="progressbar"')
  expect(highest).not.toContain('2450 RP')
})

it('renders all ten LoL tier emblems and shows the current tier on the live row', () => {
  account.playerId = ''
  const html = render()
  for (const tier of ['iron','bronze','silver','gold','platinum','emerald','diamond','master','grandmaster','challenger']) {
    expect(html).toContain('/lol_' + tier + '.png')
  }
  const board = html.split('</details>')[1]!
  expect(board).toContain('/lol_gold.png')
  expect(board).not.toContain('/lol_platinum.png')
})

it('maps every current tier to its LoL emblem in leaderboard rows, excluding placements and inactive players', () => {
  account.playerId = ''
  const sample = rows[0]!
  const ranked = [2400, 2300, 2200, 2000, 1800, 1600, 1400, 1200, 1000, 999].map((rp, i) => ({
    ...sample, id: String(i), rank: i + 1, ranked: { ...sample.ranked!, rp },
  }))
  const board = renderToStaticMarkup(<MemoryRouter><LiveBoard rows={[
    ...ranked,
    { ...sample, id: 'pending', rank: null, provisional: true },
    { ...sample, id: 'inactive', rank: null, status: 'inactive' },
  ]}/></MemoryRouter>).split('</details>')[1]!
  expect([...board.matchAll(/<image href="[^"]*\/lol_([a-z]+)\.png"/g)].map(match => match[1])).toEqual([
    'challenger', 'grandmaster', 'master', 'diamond', 'emerald', 'platinum', 'gold', 'silver', 'bronze', 'iron',
  ])
})

it('renders tiered Top 1/2/3 podium rows and overlapping Win Streak on LiveBoard', () => {
  account.playerId = ''
  const sample = rows[0]!
  const list = [
    { ...sample, id: 'p1', name: 'Ares', rank: 1, ranked: { ...sample.ranked!, rp: 2150, streakArrows: 4 } },
    { ...sample, id: 'p2', name: 'Lina', rank: 2, ranked: { ...sample.ranked!, rp: 1950 } },
    { ...sample, id: 'p3', name: 'Sven', rank: 3, ranked: { ...sample.ranked!, rp: 1820 } },
    { ...sample, id: 'p4', name: 'Normal', rank: 4, ranked: { ...sample.ranked!, rp: 1700 } },
  ]
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <LiveBoard
        rows={list}
        honors={{
          top1: { playerId: 'p1', count: 4, stage: 4 },
          top2: { playerId: 'p2' },
          top3: { playerId: 'p3' },
          streak: { playerId: 'p1', count: 6, stage: 4 },
          byPlayerId: {
            p1: {
              podium: { kind: 'top1', count: 4, stage: 4 },
              streak: { count: 6, stage: 4 },
            },
            p2: { podium: { kind: 'top2' }, streak: null },
            p3: { podium: { kind: 'top3' }, streak: null },
          },
        }}
      />
    </MemoryRouter>,
  )
  expect(html).toContain('data-podium-honor="top1"')
  expect(html).toContain('data-streak-honor="4"')
  expect(html).toContain('data-podium-honor="top2"')
  expect(html).toContain('data-podium-honor="top3"')
  expect(html).toContain('matchHonors.top1.title IV')
  expect(html).toContain('matchHonors.top1.detail')
  expect(html).toContain('aria-label="Win streak active"')
  expect(html).toContain('matchHonors.streak.title IV')
  expect(html).toContain('matchHonors.streak.detail')
  expect(html).toContain('matchHonors.top2.title')
  expect(html).toContain('matchHonors.top2.detail')
  expect(html).toContain('matchHonors.top3.title')
  expect(html).toContain('matchHonors.top3.detail')
})

it('renders active win streak on placement rows while keeping podium empty and hiding RP and tier', () => {
  account.playerId = ''
  const placementEntries = entries.slice(0, 4)
  const games = placementEntries.map((e) => ({ id: e.match_id, quarter: 1, finished: false, winners: ['p'], event: 'opening' }))
  const pending = ladder([player], placementEntries, games, 1)
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <LiveBoard
        rows={pending}
        honors={{
          top1: null,
          top2: null,
          top3: null,
          streak: { playerId: 'p', count: 5, stage: 3 },
          byPlayerId: { p: { podium: null, streak: { count: 5, stage: 3 } } },
        }}
      />
    </MemoryRouter>,
  )
  expect(html).toContain('data-streak-honor="3"')
  expect(html).not.toContain('data-podium-honor=')
  expect(html).toContain('Placement 4/5')
  expect(html).not.toContain('1536 RP')
  expect(html).not.toContain('Gold II')
})

it('renders clean LoL tier emblems without division star overlays', () => {
  const art = (score: number) => renderToStaticMarkup(<RankedBadge className="w-11" score={score}/>)
  expect(art(999)).toContain('/lol_iron.png')
  expect(art(1000)).toContain('/lol_bronze.png')
  expect(art(1200)).toContain('/lol_silver.png')
  expect(art(1400)).toContain('/lol_gold.png')
  expect(art(1600)).toContain('/lol_platinum.png')
  expect(art(1800)).toContain('/lol_emerald.png')
  expect(art(2000)).toContain('/lol_diamond.png')
  expect(art(2200)).toContain('/lol_master.png')
  expect(art(2300)).toContain('/lol_grandmaster.png')
  expect(art(2400)).toContain('/lol_challenger.png')
  expect(art(1450)).not.toContain('rank_star')
})
