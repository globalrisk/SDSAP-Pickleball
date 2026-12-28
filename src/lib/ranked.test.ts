import { describe, expect, it, vi } from 'vitest'
import { balancedOpening, climbOpening, division, getRankProgress, ladder, periodAt, type Game, type Entry, type RankedSeason } from './ranked'

import { archivedRows, snapshot } from './rankedSeasons'
vi.mock('./supabase',()=>({supabase:{}}))
const pool = ['a','b'].map(id=>({id, name:id, status:'active' as const, rating:1500, initial_rating:1500, rating_deviation:100, volatility:0,created_at:''}))
const prior = Array.from({length:5},(_,i)=>({pool_player_id:'a',match_id:'old'+i,rating:1500}))
const entry = (id:string,rating:number):Entry=>({pool_player_id:'a',match_id:id,rating})
const five=Array.from({length:5},(_,i)=>'placement'+i)
const game = (id:string, q=1, finished=true):Game=>({id,quarter:q,event:id,finished,winners:['a']})
const play = (entries:Entry[],games:Game[],q=1)=>ladder(pool,[...prior,...entries],games,q).find(p=>p.id==='a')!.ranked!

describe('capped RP convergence', () => {
  const season: RankedSeason = {
    number: 1, started_at: '2027-01-01', ended_at: null,
    openings: { a: 1400 }, final_rows: null, scoring_version: 'convergence',
  }

  it.each([
    [100, 20, 30], [100, -20, -10], [0, 20, 20], [0, -20, -20],
    [-100, 20, 10], [-100, -20, -30], [100, 120, 130], [50, 20, 26 + 2 / 3],
    [2, 300, 302], [100, 0, 0],
  ])('adjusts an RP gap of %s and skill change of %s to %s RP', (gap, change, delta) => {
    const opening = { ...season, openings: { a: 1500 - gap } }
    const rows = ladder(pool, [entry('first', 1500 + change)], [
      { ...game('first'), winners: change < 0 ? [] : ['a'] },
    ], 1, [opening])
    expect(rows.find(p => p.id === 'a')?.ranked?.points.first?.delta).toBeCloseTo(delta)
  })

  it('uses the preceding recorded skill even when a non-ranked match interrupts the streak', () => {
    const history = [entry('one', 1520), entry('two', 1540), entry('unrated', 1570),
      entry('three', 1590), entry('four', 1600), entry('five', 1610),
      entry('six', 1620), entry('seven', 1630), entry('eight', 1640), entry('loss', 1630)]
    const games = history.filter(row => row.match_id !== 'unrated').map(row => ({
      ...game(row.match_id), winners: row.match_id === 'loss' ? [] : ['a'],
    }))
    const replay = (count: number) => ladder(pool, history, games.slice(0, count), 1, [season])
      .find(p => p.id === 'a')!
    const three = replay(3).ranked!
    expect(three.points.three?.delta).toBeCloseTo(32)
    expect(three.points.unrated).toBeUndefined()
    expect(three.streakArrows).toBe(1)
    expect(replay(4).provisional).toBe(true)
    expect(replay(5).provisional).toBe(false)
    expect(replay(7).ranked?.streakArrows).toBe(5)
    const eight = replay(8).ranked!
    expect(eight.streakArrows).toBe(5)
    const before = eight.points.seven!.rp
    const correction = Math.sign(1630 - before) * Math.min(5, Math.abs(1630 - before) / 15)
    expect(eight.points.eight?.delta).toBeCloseTo(10 + correction + 6)
    expect(replay(9).ranked?.streakArrows).toBe(0)
    expect(replay(9)).toEqual(replay(9))
    expect(replay(8).ranked?.points.loss).toBeUndefined()

    const closed = { ...season, ended_at: '2027-01-10', final_rows: snapshot(ladder(pool, history, games, 1, [season])) }
    const next = { ...season, number: 2, started_at: '2027-01-11' }
    const reopened = ladder(pool, history, [], 2, [closed, next]).find(p => p.id === 'a')!.ranked!
    expect(reopened).toMatchObject({ q: 2, rp: 1400, placements: [], streakArrows: 0 })
    expect(reopened.points.eight).toEqual(eight.points.eight)
  })

  it('uses initial skill minus 100 for a player added after the season opens', () => {
    const rows = ladder(pool, [entry('not-ranked', 1540), entry('first', 1560)], [
      game('first'),
    ], 1, [{ ...season, openings: {} }])
    expect(rows.find(p => p.id === 'a')?.ranked).toMatchObject({
      openings: { 1: 1400 }, rp: 1430,
    })
  })
})

describe('climb RP scoring', () => {
  const season: RankedSeason = {
    number: 1, started_at: '2027-01-01', ended_at: null,
    openings: { a: 1400 }, final_rows: null, scoring_version: 'climb',
  }

  it('soft-compresses openings above 1400 and caps lower players at rating minus 50', () => {
    expect(climbOpening(2000)).toBe(1650)
    expect(climbOpening(1600)).toBe(1450)
    expect(climbOpening(1500)).toBe(1400)
    expect(climbOpening(1400)).toBe(1350)
    expect(climbOpening(1220)).toBe(1170)
    expect(climbOpening(850)).toBe(800)
  })

  it('scores placements at 3x wins, 1x losses, and Option A streak bonuses', () => {
    const sweepEntries = five.map((id, i) => entry(id, 1500 + (i + 1) * 15))
    const sweepGames = five.map(id => game(id))
    const sweep = ladder(pool, sweepEntries, sweepGames, 1, [season]).find(p => p.id === 'a')!.ranked!
    // 5 wins at +45 each + streak bonuses (+4, +6, +8) = +243 from 1400 -> 1643
    expect(sweep.rp).toBeCloseTo(1643)
    expect(sweep.placementRp).toBe(1643)
    expect(sweep.points.placement0?.delta).toBeCloseTo(45)
    expect(sweep.points.placement2?.delta).toBeCloseTo(49)
    expect(sweep.points.placement3?.delta).toBeCloseTo(51)
    expect(sweep.points.placement4?.delta).toBeCloseTo(53)
    expect(sweep.climbBoost).toBe(false) // skill is 1575, RP is 1643 (above skill)

    const mixedResults = [true, false, true, false, true]
    let skill = 1500
    const mixedEntries = five.map((id, i) => {
      skill += mixedResults[i] ? 15 : -15
      return entry(id, skill)
    })
    const mixedGames = five.map((id, i) => ({ ...game(id), winners: mixedResults[i] ? ['a'] : [] }))
    const mixed = ladder(pool, mixedEntries, mixedGames, 1, [season]).find(p => p.id === 'a')!.ranked!
    // 3 wins (+135) + 2 losses (-30) = +105 from 1400 -> 1505 (skill 1515, gap 10 >= 5)
    expect(mixed.rp).toBeCloseTo(1505)
    expect(mixed.climbBoost).toBe(true)

    const lossEntries = five.map((id, i) => entry(id, 1500 - (i + 1) * 15))
    const lossGames = five.map(id => ({ ...game(id), winners: [] }))
    const lossSweep = ladder(pool, lossEntries, lossGames, 1, [season]).find(p => p.id === 'a')!.ranked!
    // 5 standard losses (-75) from 1400 -> 1325
    expect(lossSweep.rp).toBeCloseTo(1325)
    expect(lossSweep.climbBoost).toBe(true) // skill is 1425, RP is 1325
  })

  it('applies one-way climb boost below skill and zero downward clamping above skill', () => {
    const placementEntries = five.map(id => entry(id, 1500))
    const placementGames = five.map(id => ({ ...game(id), winners: [] }))
    const makeAfter = (openingRp: number, change: number, win: boolean) => {
      const s = { ...season, openings: { a: openingRp } }
      const rows = ladder(pool, [...placementEntries, entry('after', 1500 + change)], [
        ...placementGames, { ...game('after'), winners: win ? ['a'] : [] },
      ], 1, [s])
      return rows.find(p => p.id === 'a')!.ranked!
    }

    // Gap 200 -> 2x (+30) + max boost (+15) = +45 on win, -30 + 15 = -15 on loss
    expect(makeAfter(1300, 15, true).points.after?.delta).toBeCloseTo(45)
    expect(makeAfter(1300, -15, false).points.after?.delta).toBeCloseTo(-15)

    // Small gap 30 -> rate 0.2 -> boost min(15, 30, 30 * 0.2 = 6) = +6 -> +36
    expect(makeAfter(1470, 15, true).points.after?.delta).toBeCloseTo(36)

    // At skill (gap 0) -> pure 2x (+30), climbBoost turns off
    const atSkill = makeAfter(1500, 15, true)
    expect(atSkill.points.after?.delta).toBeCloseTo(30)
    expect(atSkill.climbBoost).toBe(false)

    // Above skill (gap -150) -> ZERO downward clamping: pure 2x on both win and loss
    const aboveWin = makeAfter(1650, 15, true)
    expect(aboveWin.points.after?.delta).toBeCloseTo(30)
    expect(aboveWin.climbBoost).toBe(false)
    const aboveLoss = makeAfter(1650, -15, false)
    expect(aboveLoss.points.after?.delta).toBeCloseTo(-30)
    expect(aboveLoss.climbBoost).toBe(false)
  })

  it('caps Option A streak bonuses at +12 from win seven onward and uses compressed fallback for late joiners', () => {
    const ids = Array.from({ length: 8 }, (_, i) => 'w' + i)
    const history = ids.map(id => entry(id, 1500))
    const games = ids.map(id => game(id))
    const ranked = ladder(pool, history, games, 1, [{ ...season, openings: { a: 1500 } }]).find(p => p.id === 'a')!.ranked!
    // Zero skill change isolates streak bonuses: 0, 0, +4, +6, +8, +10, +12, +12
    expect(ids.map(id => ranked.points[id]?.delta)).toEqual([0, 0, 4, 6, 8, 10, 12, 12])
    expect(ranked.streakArrows).toBe(5)

    const late = ladder(pool, [entry('not-ranked', 1540), entry('first', 1560)], [
      game('first'),
    ], 1, [{ ...season, openings: {} }]).find(p => p.id === 'a')!.ranked!
    // initial_rating 1500 -> climbOpening(1500) = 1400, first placement win +20 * 3 = +60 -> 1460
    expect(late).toMatchObject({ openings: { 1: 1400 }, rp: 1460 })
    expect(late.climbBoost).toBeUndefined()
  })
  it('counts rated matchesPlayed in the current ranked season only, excluding pre-season history', () => {
    const history = [...prior, ...five.map((id, i) => entry(id, 1500 + (i + 1) * 15))]
    const games = five.map(id => game(id))
    const row = ladder(pool, history, games, 1, [season]).find(p => p.id === 'a')!
    expect(row.matchesPlayed).toBe(5)
  })
})

describe('SDSAP ranked seasons',()=>{
  it('starts from established skill without historical RP or records',()=>{
    const s=play([entry('before',1750)],[])
    expect(s.rp).toBe(1650)
    expect(s.best).toBeUndefined()
    expect(s.points).toEqual({})
  })
  it('resets once after a gap, preserving career peak only',()=>{
    const s=play(five.map(id=>entry(id,1510)),five.map(id=>game(id)),4)
    expect(s).toMatchObject({rp:1410,official:1410,wins:0,best:1460})
    expect(s.peak).toBeUndefined()
    const periods = [{number:1,started_at:'2026-01-01',ended_at:'2026-06-30'}, {number:2,started_at:'2026-07-20',ended_at:null}]
    expect(periodAt(periods,'2025-12-31')).toBeUndefined()
    expect(periodAt(periods,'2026-06-29')?.number).toBe(1)
    expect(periodAt(periods,'2026-06-30')).toBeUndefined()
    expect(periodAt(periods,'2027-09-01')?.number).toBe(2)
  })
  it('awards recovery through win ten, then amplifies losses and gains',()=>{
    const games=Array.from({length:12},(_,i)=>game(String(i)))
    games[10]!.winners=[]
    const s=play(games.map((g,i)=>entry(g.id,i<10?1510+i*10:i===10?1580:1590)),games)
    expect(s.points['9']?.rp).toBe(1600)
    expect(s.points['10']?.rp).toBe(1570)
    expect(s.rp).toBe(1585)
    expect(s.best).toBe(1600)
  })
  it('pays the capped streak bonus after recovery and only for new results', () => {
    const wins = Array.from({ length: 10 }, (_, i) => ({
      ...game('recovery-' + i),
      resultRecordedAt: '2027-01-01',
    }))
    const loss = { ...wins[0]!, id: 'loss', event: 'loss', winners: [] }
    const games = [
      ...wins,
      loss,
      ...Array.from({ length: 8 }, (_, i) => ({
        ...game('streak-' + (i + 1)),
        resultRecordedAt: i < 3 ? '2026-12-13' : '2027-01-01',
      })),
    ]
    const entries = games.map(g => entry(g.id, 1500))
    const beforeLoss = play(entries.slice(0, 10), wins)
    expect(beforeLoss.rp).toBe(1500)
    expect(play(entries.slice(0, 11), games.slice(0, 11)).streakArrows).toBe(0)
    expect(play(entries.slice(0, 14), games.slice(0, 14)).streakArrows).toBe(1)
    const current = play(entries, games)
    expect(current.streakArrows).toBe(5)
    expect(games.slice(11).map(g => current.points[g.id]?.delta)).toEqual([0, 0, 0, 3, 4, 5, 6, 6])
    const newGames = games.map(g => ({ ...g, resultRecordedAt: '2027-01-01' }))
    expect(play(entries, newGames).points['streak-3']?.delta).toBe(2)
    expect(play(entries, games, 2).streakArrows).toBeUndefined()
  })
  it('starts streak rewards during recovery only in newly opened seasons', () => {
    const season = { number: 1, started_at: '2027-01-01', ended_at: null, openings: { a: 1400 }, final_rows: null }
    const games = Array.from({ length: 4 }, (_, i) => ({
      ...game('opening-' + i),
      resultRecordedAt: '2027-01-02',
    }))
    const entries = games.map(g => entry(g.id, 1500))
    const olderSeason = { ...season, started_at: '2026-12-12' }
    const existing = ladder(pool, entries, games, 1, [olderSeason])[0]!.ranked!
    expect(existing.rp).toBe(1440)
    expect(existing.streakArrows).toBeUndefined()

    const firstTwo = ladder(pool, entries.slice(0, 2), games.slice(0, 2), 1, [season])[0]!.ranked!
    expect(firstTwo).toMatchObject({ rp: 1420, streakArrows: 0 })

    const third = ladder(pool, entries.slice(0, 3), games.slice(0, 3), 1, [season])[0]!.ranked!
    expect(third).toMatchObject({ rp: 1432, streakArrows: 1 })

    const fourth = ladder(pool, entries, games, 1, [season])[0]!.ranked!
    expect(fourth).toMatchObject({ rp: 1445, streakArrows: 2 })

    const loss = { ...game('loss'), resultRecordedAt: '2027-01-02', winners: [] }
    const afterLoss = ladder(pool, [...entries, entry('loss', 1500)], [...games, loss], 1, [season])[0]!.ranked!
    expect(afterLoss).toMatchObject({ rp: 1445, streakArrows: 0 })
  })
  it('keeps the last finished tournament score separate from live RP',()=>{
    const rows=[entry('a',1600),entry('b',1510)]
    const games=[game('a'),{...game('b'),event:'a',winners:[]}]
    expect(play(rows.slice(0,1),[game('a',1,false)])).toMatchObject({official:1400,rp:1510})
    const placements=five.map(id=>({...game(id),winners:[]}))
    const s=play([...five.map(id=>entry(id,1500)),...rows],[...placements,...games])
    expect(s).toMatchObject({best:1420,official:1420,wins:1,finish:{promotion:false,record:true,reveal:false}})
  })
  it('updates places from the event baseline including idle players',()=>{
    const history=five.flatMap(id=>[entry(id,1500),{...entry(id,1510),pool_player_id:'b'}])
    const rows=ladder(pool,[...history,entry('a',1520)],[...five.map(id=>({...game(id),winners:[]})),game('a',1,false)],1)
    expect(rows.map(r=>[r.id,r.ranked?.movement,r.ranked?.delta])).toEqual([['a',1,30],['b',-1,0]])
  })
  it('freezes standings between manual seasons and carries career records through a gap',()=>{
    const first = {number:1, started_at:'2026-01-01', ended_at:null, openings:{a:1400}, final_rows:null}
    const rated = five.map(id=>entry(id,1510))
    const rows = ladder(pool,[...prior,...rated],five.map(id=>game(id)),1,[first])
    const closed = {...first,ended_at:'2026-01-10',final_rows:snapshot(rows)}
    const second = {...first,number:2,started_at:'2026-08-01',openings:{a:1300}}
    const history=[...prior,...rated,entry('offseason',1400)]
    const newRows=ladder(pool,history,[],2,[closed,second])
    const state=newRows.find(p=>p.id==='a')!.ranked!
    expect(state).toMatchObject({q:2,best:1460,rp:1300,wins:0,openings:{1:1400,2:1300}})
    expect(state.peak).toBeUndefined()
    expect(state.previousRank).toBe(1460)
    expect(state.placements).toEqual([])
    expect(newRows.every(p=>p.rank===null)).toBe(true)
    expect(state.points.offseason).toBeUndefined()
    expect(archivedRows([closed])[0]!.ranked?.rp).toBe(1460)
    const finalRows=snapshot(newRows)
    expect(finalRows[0]!.ranked?.points).toEqual({})
    expect(archivedRows([closed,{...second,final_rows:finalRows,ended_at:'2026-12-01'}])[0]!.ranked?.points.placement4?.rp).toBe(1460)
  })
  it('unlocks rank at match five and keeps tournament records at the finish',()=>{
    const games=[...five,'sixth'].map((id,i)=>({...game(id),event:i<2?'first':'second',winners:i===1?[]:['a']}))
    const history=[...prior,...games.map((g,i)=>entry(g.id,1500+i*10))]
    const live=ladder(pool,history.slice(0,-1),games.slice(0,-1).map(g=>({...g,finished:g.event==='first'})),1)[0]!
    expect(live).toMatchObject({rank:1,provisional:false,ranked:{rp:1480,placementRp:1480,wins:4,placements:['W','L','W','W','W']}})
    expect(live.ranked?.best).toBeUndefined()
    expect(live.ranked?.finish).toBeUndefined()
    const final=ladder(pool,history,games,1)[0]!
    expect(final).toMatchObject({rank:1,provisional:false,ranked:{rp:1500,official:1500,placementRp:1480,best:1500,wins:5,finish:{promotion:false,reveal:true}}})
    expect(final.ranked?.placements).toHaveLength(5)
    expect(ladder(pool,history.slice(0,-2),games.slice(0,-2),1)[0]!.rank).toBeNull()
  })
  it('uses rounded LoL tier boundaries with 10 tiers, Iron IV-I divisions, and 100-RP Master/Grandmaster spans',()=>{
    expect([770,800,850,900,945,950,999,1000,1200,1400,1599.49,1599.5,1800,2000,2200,2300,2400,2600].map(n=>division(n).label))
      .toEqual(['Iron IV','Iron IV','Iron III','Iron II','Iron II','Iron I','Iron I','Bronze IV','Silver IV','Gold IV','Gold I','Platinum IV','Emerald IV','Diamond IV','Master','Grandmaster','Challenger','Challenger'])
    expect([770,850,945,950,1000,1200,1400,1599.49,1599.5,1800,2000,2200,2300,2400,2600].map(n=>division(n,'vi').label))
      .toEqual(['Sắt IV','Sắt III','Sắt II','Sắt I','Đồng IV','Bạc IV','Vàng IV','Vàng I','Bạch Kim IV','Lục Bảo IV','Kim Cương IV','Cao Thủ','Đại Cao Thủ','Thách Đấu','Thách Đấu'])
    expect(getRankProgress(770)).toEqual({ nextRank: 'Iron III', earned: 0, span: 50, remaining: 80 })
    expect(getRankProgress(889)).toEqual({ nextRank: 'Iron II', earned: 39, span: 50, remaining: 11 })
    expect(getRankProgress(945)).toEqual({ nextRank: 'Iron I', earned: 45, span: 50, remaining: 5 })
    expect(getRankProgress(980)).toEqual({ nextRank: 'Bronze IV', earned: 30, span: 50, remaining: 20 })
    expect(division(2235)).toMatchObject({ name: 'Master', label: 'Master', next: 2300, span: 100 })
    expect(division(2350)).toMatchObject({ name: 'Grandmaster', label: 'Grandmaster', next: 2400, span: 100 })
    expect(division(2430)).toMatchObject({ name: 'Challenger', label: 'Challenger', next: 2450, span: 50 })
  })
})

describe('balanced RP scoring', () => {
  const season: RankedSeason = {
    number: 1, started_at: '2027-01-01', ended_at: null,
    openings: { a: 1300, b: 1300, c: 1300, d: 1300 }, final_rows: null, scoring_version: 'balanced',
  }
  const fourPool = ['a', 'b', 'c', 'd'].map(id => ({
    id, name: id, status: 'active' as const, rating: 1500, initial_rating: 1500, rating_deviation: 275, volatility: 0, created_at: '',
  }))

  it('soft-compresses openings toward 1300 (Silver II) and caps lower players at rating minus 50', () => {
    expect(balancedOpening(2000)).toBe(1550)
    expect(balancedOpening(1600)).toBe(1350)
    expect(balancedOpening(1500)).toBe(1300)
    expect(balancedOpening(1400)).toBe(1250)
    expect(balancedOpening(1200)).toBe(1150)
    expect(balancedOpening(1050)).toBe(1000)
    expect(balancedOpening(850)).toBe(800)
  })

  it('keeps placement and post-placement RP swings identical regardless of raw TrueSkill RD spikes', () => {
    const runFirstMatch = (rawSkillJump: number) => {
      const history: Entry[] = [
        { pool_player_id: 'a', match_id: 'm1', rating: 1500 + rawSkillJump },
        { pool_player_id: 'b', match_id: 'm1', rating: 1500 + rawSkillJump },
        { pool_player_id: 'c', match_id: 'm1', rating: 1500 - rawSkillJump },
        { pool_player_id: 'd', match_id: 'm1', rating: 1500 - rawSkillJump },
      ]
      const games: Game[] = [{ id: 'm1', event: 'e1', quarter: 1, finished: true, winners: ['a', 'b'], losers: ['c', 'd'] }]
      const rows = ladder(fourPool, history, games, 1, [season])
      return {
        winnerDelta: rows.find(r => r.id === 'a')!.ranked!.points.m1!.delta,
        loserDelta: rows.find(r => r.id === 'c')!.ranked!.points.m1!.delta,
      }
    }
    // Fresh league (rd=275, ±81 skill swing) matches established league (rd=100, ±15 skill swing)
    const fresh = runFirstMatch(81.2)
    const established = runFirstMatch(14.9)
    expect(fresh.winnerDelta).toBeCloseTo(27)
    expect(fresh.loserDelta).toBeCloseTo(-13.5)
    expect(fresh).toEqual(established)
  })

  it('weights favorites and upsets symmetrically using pre-match team win probability', () => {
    const tiltedPool = [
      { ...fourPool[0]!, initial_rating: 1700, rating: 1700 },
      { ...fourPool[1]!, initial_rating: 1700, rating: 1700 },
      { ...fourPool[2]!, initial_rating: 1500, rating: 1500 },
      { ...fourPool[3]!, initial_rating: 1500, rating: 1500 },
    ]
    const open = { ...season, openings: { a: 1700, b: 1700, c: 1500, d: 1500 } }
    // Seed 5 neutral placement games (zero skill change, no losers) so game 6 starts at exact zero skill/RP gap
    const seedGames: Game[] = five.map(id => ({ id, event: id, quarter: 1, finished: true, winners: [] }))
    const seedHistory: Entry[] = five.flatMap(id => tiltedPool.map(p => ({ pool_player_id: p.id, match_id: id, rating: p.initial_rating })))
    const evalGame = (winners: string[], losers: string[]) => {
      const rows = ladder(
        tiltedPool,
        [...seedHistory, ...tiltedPool.map(p => ({ pool_player_id: p.id, match_id: 'g6', rating: p.initial_rating }))],
        [...seedGames, { id: 'g6', event: 'g6', quarter: 1, finished: true, winners, losers }],
        1,
        [open],
      )
      return {
        win: rows.find(r => r.id === winners[0])!.ranked!.points.g6!.delta,
        lose: rows.find(r => r.id === losers[0])!.ranked!.points.g6!.delta,
      }
    }
    const favoriteWin = evalGame(['a', 'b'], ['c', 'd'])
    const upsetWin = evalGame(['c', 'd'], ['a', 'b'])
    expect(favoriteWin.win).toBeCloseTo(-favoriteWin.lose)
    expect(upsetWin.win).toBeCloseTo(-upsetWin.lose)
    expect(favoriteWin.win).toBeLessThan(12)
    expect(favoriteWin.win).toBeGreaterThan(6)
    expect(upsetWin.win).toBeGreaterThan(24)
    expect(upsetWin.win).toBeLessThan(30)
  })

  it('scores placements (5-0 -> Gold IV, 3-2 -> Silver I, 0-5 -> Silver IV) and caps streaks at +6', () => {
    const sweepEntries = five.map((id, i) => entry(id, 1500 + (i + 1) * 15))
    const sweepGames = five.map(id => game(id))
    const sweep = ladder(pool, sweepEntries, sweepGames, 1, [season]).find(p => p.id === 'a')!.ranked!
    // 5 wins at +27 each + streak bonuses (+2, +3, +4 = +9) = +144 from 1300 -> 1444 (Gold IV)
    expect(sweep.rp).toBeCloseTo(1444)
    expect(sweep.placementRp).toBe(1444)
    expect(division(sweep.rp).label).toBe('Gold IV')
    expect(sweep.climbBoost).toBe(true) // skill 1575 > rp 1444

    const mixedResults = [true, false, true, false, true]
    let skill = 1500
    const mixedEntries = five.map((id, i) => {
      skill += mixedResults[i] ? 15 : -15
      return entry(id, skill)
    })
    const mixedGames = five.map((id, i) => ({ ...game(id), winners: mixedResults[i] ? ['a'] : [] }))
    const mixed = ladder(pool, mixedEntries, mixedGames, 1, [season]).find(p => p.id === 'a')!.ranked!
    // 3 wins (+81) + 2 losses (-27) = +54 from 1300 -> 1354 (Silver I)
    expect(mixed.rp).toBeCloseTo(1354)
    expect(division(mixed.rp).label).toBe('Silver I')

    const lossEntries = five.map((id, i) => entry(id, 1500 - (i + 1) * 15))
    const lossGames = five.map(id => ({ ...game(id), winners: [] }))
    const lossSweep = ladder(pool, lossEntries, lossGames, 1, [season]).find(p => p.id === 'a')!.ranked!
    // 5 losses (-67.5) from 1300 -> 1232.5 (Silver IV)
    expect(lossSweep.rp).toBeCloseTo(1232.5)
    expect(division(lossSweep.rp).label).toBe('Silver IV')

    const ids = Array.from({ length: 8 }, (_, i) => 'w' + i)
    const streakHistory = ids.map(id => entry(id, 1500))
    const streakGames = ids.map(id => game(id))
    const streakRanked = ladder(pool, streakHistory, streakGames, 1, [{ ...season, openings: { a: 1500 } }]).find(p => p.id === 'a')!.ranked!
    expect(ids.map(id => streakRanked.points[id]?.delta)).toEqual([0, 0, 2, 3, 4, 5, 6, 6])
    expect(streakRanked.streakArrows).toBe(5)
  })

  it('applies gentle climb boost below skill, 100-RP free buffer above skill, and soft drag far above skill', () => {
    const placementEntries = five.map(id => entry(id, 1500))
    const placementGames = five.map(id => ({ ...game(id), winners: [] }))
    const makeAfter = (openingRp: number, change: number, win: boolean) => {
      const s = { ...season, openings: { a: openingRp } }
      const rows = ladder(pool, [...placementEntries, entry('after', 1500 + change)], [
        ...placementGames, { ...game('after'), winners: win ? ['a'] : [] },
      ], 1, [s])
      return rows.find(p => p.id === 'a')!.ranked!
    }

    // Gap 200 -> base +18 + max boost +8 = +26 on win; -18 + 8 = -10 on loss
    const behindWin = makeAfter(1300, 15, true)
    expect(behindWin.points.after?.delta).toBeCloseTo(26)
    expect(behindWin.climbBoost).toBe(true)
    expect(makeAfter(1300, -15, false).points.after?.delta).toBeCloseTo(-10)

    // Within +100 buffer above skill (gap = -80) -> pure ±18, no drag
    const buffered = makeAfter(1580, 15, true)
    expect(buffered.points.after?.delta).toBeCloseTo(18)
    expect(buffered.climbBoost).toBe(false)

    // Well above skill (gap = -200, excess = 100) -> soft drag -6 (+12 on win, -24 on loss)
    expect(makeAfter(1700, 15, true).points.after?.delta).toBeCloseTo(12)
    expect(makeAfter(1700, -15, false).points.after?.delta).toBeCloseTo(-24)

    // Late joiner falls back to balancedOpening(1500) = 1300
    const late = ladder(pool, [entry('not-ranked', 1540), entry('first', 1555)], [
      game('first'),
    ], 1, [{ ...season, openings: {} }]).find(p => p.id === 'a')!.ranked!
    expect(late).toMatchObject({ openings: { 1: 1300 }, rp: 1327 })
  })

  it('prefers pre-match global winProbability over local skill odds while keeping local climb boost and drag', () => {
    // Equal local skills (1500) as in a brand-new league, but global odds say 25% underdog vs 75% favorite.
    const placementEntries: Entry[] = fourPool.map(p => ({ pool_player_id: p.id, match_id: 'p1', rating: 1500 }))
    const upsetPlacement = ladder(
      fourPool,
      placementEntries,
      [{ id: 'p1', event: 'e1', quarter: 1, finished: true, winners: ['a', 'b'], losers: ['c', 'd'], winProbability: 0.25 }],
      1,
      [season],
    )
    // Base = 36 * (1 - 0.25) = 27 -> placement win = 27 * 1.5 = +40.5, loss = -27 * 0.75 = -20.25
    expect(upsetPlacement.find(r => r.id === 'a')!.ranked!.points.p1!.delta).toBeCloseTo(40.5)
    expect(upsetPlacement.find(r => r.id === 'c')!.ranked!.points.p1!.delta).toBeCloseTo(-20.25)

    // Post-placement: keep local climb boost anchored to local skill (1500) while using global winProbability (0.75).
    const seedGames: Game[] = five.map(id => ({ id, event: id, quarter: 1, finished: true, winners: [] }))
    const seedHistory: Entry[] = five.flatMap(id => fourPool.map(p => ({ pool_player_id: p.id, match_id: id, rating: 1500 })))
    const postSeason: RankedSeason = { ...season, openings: { a: 1300, b: 1500, c: 1700, d: 1500 } }
    const postRows = ladder(
      fourPool,
      [...seedHistory, ...fourPool.map(p => ({ pool_player_id: p.id, match_id: 'g6', rating: 1500 }))],
      [...seedGames, { id: 'g6', event: 'g6', quarter: 1, finished: true, winners: ['a', 'b'], losers: ['c', 'd'], winProbability: 0.75 }],
      1,
      [postSeason],
    )
    // Global favorite win base = 36 * (1 - 0.75) = +9;
    // a has local gap +200 (1500 - 1300) -> boost = min(8, 200, 9 * 0.45) = +4.05 -> +13.05
    // b has local gap 0 -> pure +9
    // c has local gap -200 (1500 - 1700, excess 100) -> rate = min(0.35, 100/200) = 0.35 -> drag = 9 * 0.35 = 3.15 -> -12.15
    expect(postRows.find(r => r.id === 'a')!.ranked!.points.g6!.delta).toBeCloseTo(9 + 9 * 0.45)
    expect(postRows.find(r => r.id === 'b')!.ranked!.points.g6!.delta).toBeCloseTo(9)
    expect(postRows.find(r => r.id === 'c')!.ranked!.points.g6!.delta).toBeCloseTo(-9 - 9 * 0.35)
  })
})
