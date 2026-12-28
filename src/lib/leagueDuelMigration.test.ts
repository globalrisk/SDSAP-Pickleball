/// <reference types="node" />
import { describe, expect, it, vi } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { readFile, readdir } from 'node:fs/promises'
import { saveLegacyDuelResult } from './legacyDuelFixture'
import { randomUUID } from 'node:crypto'
import { startLocalSupabase } from '../../scripts/test-support/local-supabase.mjs'

const state = vi.hoisted(() => ({ client: null as SupabaseClient | null }))
vi.mock('./supabase', () => ({ supabase: {
  from(table: string) { return state.client!.from(table) },
  rpc(name: string, args: Record<string, unknown>) { return state.client!.rpc(name, args) },
} }))
import { fetchMatches, fetchTeamsWithPlayers, recordResult } from './api'
import { fetchLeagueDuelDraftPreview, generateLeagueDuelSeasonMatches, replaceLeagueDuelMatchPlayer, saveLeagueDuelDraft, setSeasonFormat } from './leagueTeamDuelApi'
import { saveSeasonRoster } from './seasonRosterApi'

const migration = '20261002170215_league_duel_tier_partnerships.sql'

describe('tier migration over populated mirror history', () => {
  it('preserves all stored data, keeps mirror results valid, and rebuilds only an empty target draft', async () => {
    const api = await startLocalSupabase({ beforeMigration: migration })
    try {
      state.client = createClient(api.url, 'local-anon-key', { global: { headers: { Authorization: `Bearer ${api.token}` } }, auth: { persistSession: false, autoRefreshToken: false } })
      const { leagueId, seasonId, players } = api.seeded!
      async function legacyDraft(league: string, season: string) {
        await setSeasonFormat(season, 'team_duel')
        const snapshot = (await state.client!.rpc('league_duel_rating_snapshot', { p_league_id: league })).data!
        const saved = await state.client!.rpc('save_league_duel_draft_atomic', {
          p_season_id: season, p_expected_rating_revision: snapshot.revision, p_expected_rating_fingerprint: snapshot.fingerprint,
          p_squads: [players.slice(0, 7), players.slice(7)].map((squad, i) => ({ name: `Legacy ${i}`, color: '#15803d', poolPlayerIds: squad.map((p) => p.id) })),
        })
        expect(saved.error).toBeNull()
      }
      await legacyDraft(leagueId, seasonId)
      const generation = await state.client!.rpc('generate_league_duel_matches_atomic', { p_season_id: seasonId })
      expect(generation.error).toBeNull()
      expect(generation.data).toBe(21)
      const fixtures = await fetchMatches(seasonId, leagueId)
      const first = fixtures[0]!
      await saveLegacyDuelResult(state.client!, leagueId, first, 11, 7)

      const otherLeague = randomUUID(), emptySeason = randomUUID()
      await api.db.query('SELECT public.create_league_atomic($1,$2,$3,$4,$5,$6,$7,$8)', [otherLeague, `empty-draft-${otherLeague}`, 'Empty draft', emptySeason, 'Season 13 fixture-free copy',
        JSON.stringify(players.map((player) => ({ ...player, is_new: false }))), '[]', '[]'])
      await saveSeasonRoster(emptySeason, players.map((p) => p.id))
      await legacyDraft(otherLeague, emptySeason)
      const originalRoster = (await api.db.query('SELECT * FROM public.season_roster WHERE season_id = $1 ORDER BY pool_player_id', [emptySeason])).rows
      const originalSeason = (await api.db.query('SELECT to_jsonb(s) - ARRAY[\'duel_draft_rating_revision\', \'duel_draft_rating_fingerprint\'] AS data FROM public.seasons s WHERE id = $1', [emptySeason])).rows
      const storedData = async () => {
        const data: Record<string, unknown> = {}
        const addedColumns = ['duel_tier', 'duel_schedule_mode', 'duel_draft_priority', 'betting_closed_at', 'badge',
          'duel_planned_home_pool_player_ids', 'duel_planned_away_pool_player_ids', 'duel_game_in_fixture', 'avatar_url',
          'mixer_sequence_number']
        for (const table of ['seasons', 'season_roster', 'teams', 'players', 'matches', 'league_players', 'player_pool', 'rating_state', 'rating_history']) {
          data[table] = (await api.db.query(`SELECT to_jsonb(t) - $1::text[] AS data FROM public.${table} t ORDER BY (to_jsonb(t) - $1::text[])::text`, [addedColumns])).rows
        }
        return data
      }
      const before = await storedData()
      for (const file of (await readdir('supabase/migrations')).filter((file) => file >= migration && file.endsWith('.sql')).sort()) {
        // Exercise upgrades from a database without the historical lineup columns.
        if (file === '20261112173410_record_season17_duel_stand_in.sql') continue
        await api.db.exec(await readFile(`supabase/migrations/${file}`, 'utf8'))
      }
      const after = await storedData()
      // Legacy match rows become game one of their fixtures.
      expect((await api.db.query('SELECT DISTINCT duel_game_in_fixture FROM public.matches')).rows)
        .toEqual([{ duel_game_in_fixture: 1 }])
      // New draft columns do not change any previously stored value.
      for (const row of after.seasons as { data: Record<string, unknown> }[]) {
        expect(row.data.duel_draft_plan).toBeNull()
        expect(row.data.duel_draft_plan_hash).toBeNull()
        expect(row.data.mixer_plan).toBeNull()
        expect(row.data.mixer_plan_hash).toBeNull()
        expect(row.data.mixer_lineup_revision).toBe(0)
        delete row.data.duel_draft_plan
        delete row.data.duel_draft_plan_hash
        delete row.data.mixer_plan
        delete row.data.mixer_plan_hash
        delete row.data.mixer_lineup_revision
      }
      expect(after).toEqual(before)
      expect((await api.db.query('SELECT count(*) AS n FROM public.league_players WHERE badge IS NOT NULL')).rows[0]).toEqual({ n: 0 })
      expect((await api.db.query('SELECT count(*) AS n FROM public.player_pool WHERE avatar_url IS NOT NULL')).rows[0]).toEqual({ n: 0 })
      expect((await state.client!.rpc('validate_league_duel_season', { p_season_id: seasonId })).error).toBeNull()
      const lineups = (games: typeof fixtures) => games.map((game) => [game.id, game.home_pool_player_ids, game.away_pool_player_ids]).sort((a, b) => String(a[0]).localeCompare(String(b[0])))
      expect(lineups(await fetchMatches(seasonId, leagueId))).toEqual(lineups(fixtures))
      await recordResult(first.id, { winnerTeamId: first.away_team_id, homeScore: 8, awayScore: 11 })
      expect((await fetchMatches(seasonId, leagueId)).find((game) => game.id === first.id)?.winner_team_id).toBe(first.away_team_id)
      const frozenHistory = await fetchMatches(seasonId, leagueId)
      await expect(generateLeagueDuelSeasonMatches(emptySeason)).rejects.toThrow(/tier-matched draft/)
      const preview = await fetchLeagueDuelDraftPreview(otherLeague, emptySeason, players.map((p) => p.id))
      await saveLeagueDuelDraft(emptySeason, preview.drafts[0]!, ['Fresh A', 'Fresh B'], preview.revision, preview.fingerprint)
      expect(await generateLeagueDuelSeasonMatches(emptySeason)).toBe(21)
      expect((await api.db.query('SELECT * FROM public.season_roster WHERE season_id = $1 ORDER BY pool_player_id', [emptySeason])).rows).toEqual(originalRoster)
      expect((await api.db.query('SELECT to_jsonb(s) - ARRAY[\'duel_draft_plan\', \'duel_draft_plan_hash\', \'duel_schedule_mode\', \'duel_draft_priority\', \'duel_draft_rating_revision\', \'duel_draft_rating_fingerprint\', \'mixer_plan\', \'mixer_plan_hash\', \'mixer_lineup_revision\'] AS data FROM public.seasons s WHERE id = $1', [emptySeason])).rows).toEqual(originalSeason)
      expect(await fetchMatches(seasonId, leagueId)).toEqual(frozenHistory)
      const mirror = frozenHistory.find((game) => game.status === 'scheduled')!
      const tiered = (await fetchMatches(emptySeason, otherLeague))[0]!
      for (const [match, league] of [[mirror, leagueId], [tiered, otherLeague]] as const) {
        const teams = await fetchTeamsWithPlayers(match.season_id)
        const home = teams.find((team) => team.id === match.home_team_id)!
        const incoming = home.players.find((player) => !match.home_pool_player_ids!.includes(player.pool_player_id))!.pool_player_id
        await replaceLeagueDuelMatchPlayer(match.id, match.home_pool_player_ids![0], incoming, match.home_pool_player_ids!, match.away_pool_player_ids!)
        await recordResult(match.id, { winnerTeamId: match.home_team_id, homeScore: 11, awayScore: 8 })
        expect((await fetchMatches(match.season_id, league)).find((game) => game.id === match.id)).toMatchObject({
          status: 'completed',
          home_pool_player_ids: [incoming, match.home_pool_player_ids![1]],
          duel_planned_home_pool_player_ids: match.home_pool_player_ids,
        })
        expect((await state.client!.rpc('validate_league_duel_season', { p_season_id: match.season_id })).error).toBeNull()
      }
    } finally { await api.close() }
  }, 30000)
})
