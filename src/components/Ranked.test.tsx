import { expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { LiveBoard, RankChart } from './Ranked'
import { RankedBadge } from './RankCrest'
import { ladder } from '../lib/ranked'
import { rankedHistory } from '../lib/rankedHistory'
import type { PlayerProfile, RatingHistoryPoint } from '../types'

vi.mock('../lib/supabase',()=>({supabase:{}}))
const account=vi.hoisted(()=>({playerId:''}))
vi.mock('../hooks/useBets',()=>({useMyPlayerAccount:()=>({data:account})}))
vi.mock('../context/LeagueContext',()=>({useLeague:()=>({leaguePath:(path:string)=>path})}))
vi.mock('react-i18next',()=>({useTranslation:()=>({i18n:{language:'en'}, t:(key:string)=>key})}))
const player = {id:'p',name:'Mai',status:'active' as const,initial_rating:1596,rating:1643,rating_deviation:80,volatility:0,created_at:''}
const entries = Array.from({length:5},(_,i)=>({match_id:'old'+i,pool_player_id:'p',rating:1596}))
const rows = ladder([player],[...entries,{match_id:'live',pool_player_id:'p',rating:1643}],
  [...entries.map(e=>({id:e.match_id,quarter:1,finished:true,winners:[],event:'opening'})),
    {id:'live',quarter:1,finished:false,winners:['p'],event:'event'}],1)
const render = ()=>renderToStaticMarkup(<MemoryRouter><LiveBoard rows={rows}/></MemoryRouter>)
it('shows the current tier and points publicly, with progress for the linked account',()=>{
  account.playerId=''
  const publicView=render()
  expect(publicView).toContain('Legend III')
  expect(publicView).not.toContain('Archon I')
  expect(publicView).toContain('1553 RP')
  expect(publicView).not.toContain('Projected')
  expect(publicView).not.toContain('1643')
  account.playerId='p'
  const personal=render()
  expect(personal).not.toContain('Projected')
  expect(personal).toContain('Legend III')
  expect(personal).toContain('Personal best')
})
it('reveals tier and RP after match five in an ongoing tournament',()=>{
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
  expect(result).toContain('Legend IV')
  expect(result).toContain('1546 RP')
  expect(rankedHistory(placed[0]!.ranked!,[{matchId:'old4',rating:1596} as RatingHistoryPoint]).at(-1)).toMatchObject({legacy:false,rating:1546})
})
it('preserves historical results and excludes their ratings from the chart',()=>{
  const ranked=rows[0]!.ranked!
  const raw=['legacy','live'].map((matchId,i)=>({id:matchId,matchId,result:'W',rating:1643,sequence:i+1})) as RatingHistoryPoint[]
  const history=rankedHistory(ranked,raw)
  expect(history[0]).toMatchObject({legacy:true,result:'W'})
  expect(history.map(p=>p.rating)).toEqual([0,1496,1553])
  const chart=renderToStaticMarkup(<RankChart profile={{history,ranked} as PlayerProfile}/>)
  expect(chart).toContain('Ranked season 1')
  expect(chart).not.toContain('1643')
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
  expect(html).toContain('RP gains and losses adjust')
  expect(html).toContain('1554 RP')
  expect(html).not.toContain('Recovery wins')
  expect(html).not.toContain('1.5× RP')
  const raw = [{ id: 'live', matchId: 'live', result: 'W', sequence: 1 }] as RatingHistoryPoint[]
  expect(rankedHistory(ranked, raw).map(point => point.rating)).toEqual([1496, 1554])
})

it('shows climb guidance, rounded RP history, and the Climb Boost indicator when active', () => {
  account.playerId = 'p'
  const row = rows[0]!
  const period = { number: 1, started_at: '2027-01-01', ended_at: null, scoring_version: 'climb' as const }
  const ranked = {
    ...row.ranked!, periods: [period], rp: 1453.6, openings: { 1: 1396.4 }, climbBoost: true,
    points: { ...row.ranked!.points, live: { q: 1, rp: 1453.6, delta: 57.2 } },
  }
  const activeHtml = renderToStaticMarkup(<MemoryRouter><LiveBoard rows={[{ ...row, ranked }]}/></MemoryRouter>)
  expect(activeHtml).toContain('soft-compressed openings below your matchmaking skill')
  expect(activeHtml).toContain('Climb boost active')
  expect(activeHtml).toContain('1454 RP')
  expect(activeHtml).not.toContain('Recovery wins')
  const raw = [{ id: 'live', matchId: 'live', result: 'W', sequence: 1 }] as RatingHistoryPoint[]
  expect(rankedHistory(ranked, raw).map(point => point.rating)).toEqual([1396, 1454])

  const caughtUpHtml = renderToStaticMarkup(
    <MemoryRouter><LiveBoard rows={[{ ...row, ranked: { ...ranked, climbBoost: false } }]}/></MemoryRouter>,
  )
  expect(caughtUpHtml).not.toContain('Climb boost active')
})

it('renders the eight tier assets and shows the current division on the live row', () => {
  account.playerId = ''
  const html = render()
  for (const tier of [1,2,3,4,5,6,7,8]) {
    expect(html).toContain('/rank_icon_' + tier + '.png')
  }
  const board = html.split('</details>')[1]!
  expect(board).toContain('/rank_icon_5.png')
  expect(board).toContain('/rank_star_2.png')
  expect(board).not.toContain('/rank_icon_4.png')
})

it('maps every current tier to its crest in leaderboard rows, excluding placements and inactive players', () => {
  account.playerId = ''
  const sample = rows[0]!
  const ranked = [2100, 1900, 1700, 1500, 1300, 1100, 900, 899].map((rp, i) => ({
    ...sample, id: String(i), rank: i + 1, ranked: { ...sample.ranked!, rp },
  }))
  const board = renderToStaticMarkup(<MemoryRouter><LiveBoard rows={[
    ...ranked,
    { ...sample, id: 'pending', rank: null, provisional: true },
    { ...sample, id: 'inactive', rank: null, status: 'inactive' },
  ]}/></MemoryRouter>).split('</details>')[1]!
  expect([...board.matchAll(/<image href="[^"]*\/rank_icon_(\d)\.png"/g)].map(match => match[1])).toEqual([
    '8', '7', '6', '5', '4', '3', '2', '1',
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
  expect(html).toContain('rankings.honorTop1Finishes')
  expect(html).toContain('aria-label="Win streak active"')
  expect(html).not.toContain('rankings.honorStreakUnstoppable')
  expect(html).toContain('rankings.honorTop2')
  expect(html).toContain('rankings.honorTop3')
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
  expect(html).not.toContain('Legend IV')
})

it('adds a star per division and leaves undivided medals bare', () => {
  const art = (score: number) => renderToStaticMarkup(<RankedBadge className="w-11" score={score}/>)
  for (const base of [900, 1100, 1300, 1500, 1700, 1900]) {
    for (let step = 0; step < 4; step++) {
      expect(art(base + step * 50)).toContain(`/rank_star_${step + 1}.png`)
    }
  }
  expect(art(899)).not.toContain('rank_star')
  expect(art(2100)).not.toContain('rank_star')
})
