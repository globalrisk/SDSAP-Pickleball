import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { expect, it, vi } from 'vitest'
import { startLocalSupabase } from '../../scripts/test-support/local-supabase.mjs'

const mocked = vi.hoisted(() => ({ client: null as SupabaseClient | null }))
vi.mock('./supabase', () => ({ supabase: {
  from(table: string) { return mocked.client!.from(table) },
  rpc(name: string, args: Record<string, unknown>) { return mocked.client!.rpc(name, args) },
} }))

import { fetchPlayerRankings } from './api'
import { buildRatingsReplacement } from './ratingRepository'
import { teamWinProbability } from './ratings'

it('keeps league ratings isolated and rejects competing global rebuilds without partial writes', async () => {
  const api = await startLocalSupabase()
  try {
    const { leagueId, seasonId, players } = api.seeded!
    const second = crypto.randomUUID()
    const season = crypto.randomUUID()
    const four = players.slice(0, 4)
    const shared = four[0]!
    const db = createClient(api.url, 'local-anon-key', {
      global: { headers: { Authorization: `Bearer ${api.token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    await api.db.query('SELECT public.create_league_atomic($1,$2,$3,$4,$5,$6,$7,$8)', [
      second, 'second-league', 'Second league', season, 'First season',
      four.map(({ id, name }) => ({ id, name, is_new: false, initial_rating: 1500 })), [], [],
    ])
    async function fixture(id: string, daysAgo: number) {
      const home = crypto.randomUUID()
      const away = crypto.randomUUID()
      const matchId = crypto.randomUUID()
      await api.db.exec('BEGIN')
      await api.db.query(`INSERT INTO public.teams (id, season_id, name, color)
        VALUES ($1, $3, 'Home', '#008000'), ($2, $3, 'Away', '#0000ff')`, [home, away, id])
      for (const [index, player] of four.entries()) {
        await api.db.query('INSERT INTO public.players (season_id,team_id,pool_player_id,name) VALUES ($1,$2,$3,$4)',
          [id, index < 2 ? home : away, player.id, player.name])
      }
      await api.db.query(`INSERT INTO public.matches
        (id,season_id,home_team_id,away_team_id,round_number,home_pool_player_ids,away_pool_player_ids,
         status,winner_team_id,home_score,away_score,result_recorded_at)
        VALUES ($1,$2,$3,$4,1,$5,$6,'completed',$3,11,8,$7)`, [
        matchId, id, home, away, four.slice(0, 2).map(p => p.id), four.slice(2).map(p => p.id),
        new Date(Date.now() - daysAgo * 86400000).toISOString(),
      ])
      await api.db.exec('COMMIT')
      return matchId
    }
    const firstMatch = await fixture(seasonId, 2)
    const outside = await fixture(season, 1)
    const replace = (league: string, result: Awaited<ReturnType<typeof buildRatingsReplacement>>, client = db) =>
      client.rpc('replace_ratings_atomic', {
        p_league_id: league, p_expected_revision: result.expectedRevision,
        p_history_rows: result.historyRows,
        p_player_ratings: { local: result.playerRatings, global: result.global },
      })
    const current = async (league: string) => (await api.db.query(
      'SELECT pool_player_id, rating, rating_deviation FROM public.league_players WHERE league_id = $1 ORDER BY pool_player_id',
      [league])).rows
    const first = await buildRatingsReplacement(db, leagueId)
    const stale = await buildRatingsReplacement(db, second)
    expect(stale.global.historyRows.find(row => row.pool_player_id === shared.id)?.rating).toBe(shared.initial_rating)
    expect(stale.historyRows.find(row => row.pool_player_id === shared.id)?.rating).toBe(1500)
    expect(first.global.historyRows.filter(row => row.match_id).map(row => row.match_id))
      .toEqual([...Array(4).fill(firstMatch), ...Array(4).fill(outside)])
    expect(first.historyRows.filter(row => row.match_id).map(row => row.match_id)).toEqual(Array(4).fill(firstMatch))

    const untouched = await current(second)
    const account = await api.addAccount({ email: 'member@example.test', role: 'player' })
    for (const token of [null, account.token]) {
      const reader = createClient(api.url, 'local-anon-key', {
        global: { headers: token ? { Authorization: `Bearer ${token}` } : {} },
        auth: { persistSession: false, autoRefreshToken: false },
      })
      expect((await replace(leagueId, first, reader)).error).toBeTruthy()
      expect((await reader.rpc('balancing_players', { p_league_id: leagueId })).error?.code).toBe('42501')
      for (const table of ['global_rating_state', 'global_rating_seeds', 'global_skills', 'global_rating_history']) {
        const response = await reader.from(table).select('*')
        expect(response.error || response.data?.length === 0).toBeTruthy()
      }
      expect((await reader.from('league_players').select('pool_player_id')).data?.length).toBeGreaterThan(0)
    }
    expect((await replace(leagueId, first)).error).toBeNull()
    const baseline = await current(leagueId)
    expect((await replace(second, stale)).error?.code).toBe('40001')
    expect(await current(second)).toEqual(untouched)
    const retry = await buildRatingsReplacement(db, second)
    expect(retry.expectedRevision).toBe(stale.expectedRevision)
    expect(retry.global.expectedRevision).toBeGreaterThan(stale.global.expectedRevision)
    expect((await replace(second, retry)).error).toBeNull()
    expect(await current(second)).not.toEqual(untouched)

    await api.db.query('UPDATE public.matches SET winner_team_id=away_team_id,home_score=8,away_score=11 WHERE id=$1', [outside])
    const corrected = await buildRatingsReplacement(db, second)
    expect((await replace(second, corrected)).error).toBeNull()
    expect(await current(leagueId)).toEqual(baseline)
    const rebuild = await buildRatingsReplacement(db, leagueId)
    expect(rebuild.playerRatings).toEqual(first.playerRatings)
    expect(rebuild.global.playerRatings).not.toEqual(first.global.playerRatings)
    expect(rebuild.global.playerRatings).toEqual(corrected.global.playerRatings)
    const stored = await api.db.query('SELECT rating, rating_deviation FROM public.global_skills WHERE pool_player_id=$1', [shared.id])
    const expected = corrected.global.playerRatings.find(p => p.id === shared.id)!
    expect(stored.rows[0]).toEqual({ rating: expected.rating, rating_deviation: expected.rating_deviation })

    // Verify scheduled match win probabilities use global TrueSkill for anon, player, and admin
    // even when local league_players ratings are identical.
    await api.db.query('UPDATE public.league_players SET rating = 1500, rating_deviation = 275 WHERE league_id = $1', [second])
    const nextSeason = crypto.randomUUID()
    const scheduledHome = crypto.randomUUID()
    const scheduledAway = crypto.randomUUID()
    const scheduledMatch = crypto.randomUUID()
    await api.db.exec('BEGIN')
    await api.db.query("UPDATE public.seasons SET status = 'archived', ends_at = now() WHERE id = $1", [season])
    await api.db.query("INSERT INTO public.seasons (id, league_id, name, status) VALUES ($1, $2, 'Second season', 'active')", [nextSeason, second])
    await api.db.query(`INSERT INTO public.teams (id, season_id, name, color)
      VALUES ($1, $3, 'Global Home', '#008000'), ($2, $3, 'Global Away', '#0000ff')`, [scheduledHome, scheduledAway, nextSeason])
    for (const [index, player] of four.entries()) {
      await api.db.query('INSERT INTO public.players (season_id,team_id,pool_player_id,name) VALUES ($1,$2,$3,$4)',
        [nextSeason, index < 2 ? scheduledHome : scheduledAway, player.id, player.name])
    }
    await api.db.query(`INSERT INTO public.matches
      (id,season_id,home_team_id,away_team_id,round_number,home_pool_player_ids,away_pool_player_ids,status)
      VALUES ($1,$2,$3,$4,1,$5,$6,'scheduled')`, [
      scheduledMatch, nextSeason, scheduledHome, scheduledAway, four.slice(0, 2).map(p => p.id), four.slice(2).map(p => p.id),
    ])
    await api.db.exec('COMMIT')
    const globalSkill = (id: string) => {
      const row = corrected.global.playerRatings.find(p => p.id === id)!
      return { rating: row.rating, rd: row.rating_deviation, volatility: 0 }
    }
    const expectedGlobalProb = teamWinProbability(
      four.slice(0, 2).map(p => globalSkill(p.id)),
      four.slice(2).map(p => globalSkill(p.id)),
    )!
    expect(Math.abs(expectedGlobalProb - 0.5)).toBeGreaterThan(0.01)
    for (const token of [null, account.token, api.token]) {
      const reader = createClient(api.url, 'local-anon-key', {
        global: { headers: token ? { Authorization: `Bearer ${token}` } : {} },
        auth: { persistSession: false, autoRefreshToken: false },
      })
      const { data, error } = await reader.rpc('season_match_win_probabilities', { p_season_id: nextSeason })
      expect(error).toBeNull()
      const row = (data as { match_id: string; home_win_probability: number }[]).find(r => r.match_id === scheduledMatch)
      expect(row?.home_win_probability).toBeCloseTo(expectedGlobalProb, 10)
    }

    // Verify balanced ranked RP in League B uses pre-match global win probability
    // (matching Match Card odds) even when League B local skills all start at 1500,
    // and updates live if an earlier League A result is corrected.
    const revB = Number((await api.db.query<{ revision: string | number }>('SELECT revision FROM public.rating_state WHERE league_id = $1', [second])).rows[0]!.revision)
    expect((await db.rpc('manage_ranked_season', { p_league: second, p_number: 1, p_revision: revB, p_final: null })).error).toBeNull()
    // Ensure the scheduled match is completed after the ranked season started, with the global underdog winning.
    const rankedStartedAt = (await api.db.query<{ started_at: string }>('SELECT started_at FROM public.ranked_seasons WHERE league_id = $1 AND number = 1', [second])).rows[0]!.started_at
    const afterStart = new Date(Date.parse(rankedStartedAt) + 60000).toISOString()
    const laterMatch = crypto.randomUUID()
    const afterLater = new Date(Date.parse(rankedStartedAt) + 120000).toISOString()
    await api.db.query(`UPDATE public.matches
      SET status = 'completed', winner_team_id = $2, home_score = 8, away_score = 11, result_recorded_at = $3
      WHERE id = $1`, [scheduledMatch, scheduledAway, afterStart])
    const afterFirstB = await buildRatingsReplacement(db, second)
    expect((await replace(second, afterFirstB)).error).toBeNull()

    // Record a second completed match in a follow-up season so live global_skills move away from scheduledMatch's pre-match state.
    const laterSeason = crypto.randomUUID()
    const laterHome = crypto.randomUUID()
    const laterAway = crypto.randomUUID()
    await api.db.exec('BEGIN')
    await api.db.query("UPDATE public.seasons SET status = 'archived', ends_at = now() WHERE id = $1", [nextSeason])
    await api.db.query("INSERT INTO public.seasons (id, league_id, name, status) VALUES ($1, $2, 'Third season', 'active')", [laterSeason, second])
    await api.db.query(`INSERT INTO public.teams (id, season_id, name, color)
      VALUES ($1, $3, 'Later Home', '#008000'), ($2, $3, 'Later Away', '#0000ff')`, [laterHome, laterAway, laterSeason])
    for (const [index, player] of four.entries()) {
      await api.db.query('INSERT INTO public.players (season_id,team_id,pool_player_id,name) VALUES ($1,$2,$3,$4)',
        [laterSeason, index < 2 ? laterHome : laterAway, player.id, player.name])
    }
    await api.db.query(`INSERT INTO public.matches
      (id,season_id,home_team_id,away_team_id,round_number,home_pool_player_ids,away_pool_player_ids,
       status,winner_team_id,home_score,away_score,result_recorded_at)
      VALUES ($1,$2,$3,$4,1,$5,$6,'completed',$3,11,4,$7)`, [
      laterMatch, laterSeason, laterHome, laterAway,
      four.slice(0, 2).map(p => p.id), four.slice(2).map(p => p.id), afterLater,
    ])
    await api.db.exec('COMMIT')
    const afterSecondB = await buildRatingsReplacement(db, second)
    expect((await replace(second, afterSecondB)).error).toBeNull()

    // Pre-match probability for scheduledMatch (where away won) is 1 - expectedGlobalProb.
    const expectedWinnerProb = 1 - expectedGlobalProb
    for (const token of [null, account.token, api.token]) {
      const reader = createClient(api.url, 'local-anon-key', {
        global: { headers: token ? { Authorization: `Bearer ${token}` } : {} },
        auth: { persistSession: false, autoRefreshToken: false },
      })
      const rankedProbRes = await reader.rpc('ranked_match_win_probabilities', { p_league_id: second })
      expect(rankedProbRes.error).toBeNull()
      const rankedRow = (rankedProbRes.data as { match_id: string; winner_win_probability: number }[])
        .find(r => r.match_id === scheduledMatch)
      expect(rankedRow?.winner_win_probability).toBeCloseTo(expectedWinnerProb, 10)

      // season_match_win_probabilities also preserves pre-match odds for the completed match (not post-laterMatch live skills).
      const seasonProbRes = await reader.rpc('season_match_win_probabilities', { p_season_id: nextSeason })
      expect(seasonProbRes.error).toBeNull()
      const seasonRow = (seasonProbRes.data as { match_id: string; home_win_probability: number }[])
        .find(r => r.match_id === scheduledMatch)
      expect(seasonRow?.home_win_probability).toBeCloseTo(expectedGlobalProb, 10)
    }

    // fetchPlayerRankings (called as anonymous viewer) uses that exact pre-match global probability for placement RP.
    mocked.client = createClient(api.url, 'local-anon-key', {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const rankingsBefore = await fetchPlayerRankings({ id: second, equal_ranked_start: true })
    const awayWinner = rankingsBefore.find(r => r.id === four[2]!.id)!
    const homeLoser = rankingsBefore.find(r => r.id === four[0]!.id)!
    const expectedBase = 36 * (1 - expectedWinnerProb)
    expect(awayWinner.ranked!.points[scheduledMatch]!.delta).toBeCloseTo(expectedBase * 1.5, 6)
    expect(homeLoser.ranked!.points[scheduledMatch]!.delta).toBeCloseTo(-expectedBase * 0.75, 6)

    // Correcting League A's earlier match changes global pre-match odds and live-recalculates League B's open ranked RP.
    await api.db.query('UPDATE public.matches SET winner_team_id = away_team_id, home_score = 7, away_score = 11 WHERE id = $1', [firstMatch])
    const afterCorrectionA = await buildRatingsReplacement(db, leagueId)
    expect((await replace(leagueId, afterCorrectionA)).error).toBeNull()

    const rankingsAfter = await fetchPlayerRankings({ id: second, equal_ranked_start: true })
    const awayWinnerAfter = rankingsAfter.find(r => r.id === four[2]!.id)!
    expect(awayWinnerAfter.ranked!.points[scheduledMatch]!.delta).not.toBeCloseTo(
      awayWinner.ranked!.points[scheduledMatch]!.delta,
      2,
    )
  } finally {
    mocked.client = null
    await api.close()
  }
}, 60000)
