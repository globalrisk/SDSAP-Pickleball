begin;

-- Verify global TrueSkill match win probabilities across roles and lineup formats
-- without exposing raw global_skills or global_rating_seeds to non-admins.
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"81000000-0000-4000-8000-000000000001","app_metadata":{"role":"admin"}}',
  true
);

do $$
declare
  v_league_a uuid := '81000000-0000-4000-8000-000000000010';
  v_league_b uuid := '81000000-0000-4000-8000-000000000020';
  v_season_a uuid := '81000000-0000-4000-8000-000000000011';
  v_season_b uuid := '81000000-0000-4000-8000-000000000021';
  v_p1 uuid := '81000000-0000-4000-8000-000000000101';
  v_p2 uuid := '81000000-0000-4000-8000-000000000102';
  v_p3 uuid := '81000000-0000-4000-8000-000000000103';
  v_p4 uuid := '81000000-0000-4000-8000-000000000104';
  v_home_team uuid := '81000000-0000-4000-8000-000000000201';
  v_away_team uuid := '81000000-0000-4000-8000-000000000202';
  v_home_team_2 uuid := '81000000-0000-4000-8000-000000000203';
  v_away_team_2 uuid := '81000000-0000-4000-8000-000000000204';
  v_home_team_3 uuid := '81000000-0000-4000-8000-000000000205';
  v_away_team_3 uuid := '81000000-0000-4000-8000-000000000206';
  v_home_team_4 uuid := '81000000-0000-4000-8000-000000000207';
  v_away_team_4 uuid := '81000000-0000-4000-8000-000000000208';
  v_match_rr uuid := '81000000-0000-4000-8000-000000000301';
  v_match_explicit uuid := '81000000-0000-4000-8000-000000000302';
  v_match_completed uuid := '81000000-0000-4000-8000-000000000303';
  v_match_unreplayed uuid := '81000000-0000-4000-8000-000000000304';
  v_expected double precision;
  v_expected_pre double precision;
  v_actual double precision;
  v_count integer;
begin
  -- League A establishes initial global seeds; League B starts everyone at 1500 locally.
  perform create_league_atomic(
    v_league_a,
    'global-prob-a',
    'Global Prob A',
    v_season_a,
    'Season A1',
    jsonb_build_array(
      jsonb_build_object('id', v_p1, 'name', 'Ace One', 'is_new', true, 'initial_rating', 1800),
      jsonb_build_object('id', v_p2, 'name', 'Ace Two', 'is_new', true, 'initial_rating', 1750),
      jsonb_build_object('id', v_p3, 'name', 'Challenger One', 'is_new', true, 'initial_rating', 1350),
      jsonb_build_object('id', v_p4, 'name', 'Challenger Two', 'is_new', true, 'initial_rating', 1300)
    ),
    '[]'::jsonb,
    '[]'::jsonb
  );

  perform create_league_atomic(
    v_league_b,
    'global-prob-b',
    'Global Prob B',
    v_season_b,
    'Season B1',
    jsonb_build_array(
      jsonb_build_object('id', v_p1, 'name', 'Ace One', 'is_new', false, 'initial_rating', 1500),
      jsonb_build_object('id', v_p2, 'name', 'Ace Two', 'is_new', false, 'initial_rating', 1500),
      jsonb_build_object('id', v_p3, 'name', 'Challenger One', 'is_new', false, 'initial_rating', 1500),
      jsonb_build_object('id', v_p4, 'name', 'Challenger Two', 'is_new', false, 'initial_rating', 1500)
    ),
    '[]'::jsonb,
    '[]'::jsonb
  );

  -- Populate global_skills directly to simulate completed cross-league replay.
  update public.global_rating_state set initialized = true where singleton;
  insert into public.global_skills (pool_player_id, rating, rating_deviation)
  values
    (v_p1, 1850, 120),
    (v_p2, 1750, 120),
    (v_p3, 1400, 120),
    (v_p4, 1300, 120)
  on conflict (pool_player_id) do update
    set rating = excluded.rating,
        rating_deviation = excluded.rating_deviation;

  insert into public.teams (id, season_id, name, color)
  values
    (v_home_team, v_season_b, 'Home Pair', '#2563eb'),
    (v_away_team, v_season_b, 'Away Pair', '#ea580c'),
    (v_home_team_2, v_season_b, 'Explicit Home', '#16a34a'),
    (v_away_team_2, v_season_b, 'Explicit Away', '#9333ea'),
    (v_home_team_3, v_season_b, 'Completed Home', '#0891b2'),
    (v_away_team_3, v_season_b, 'Completed Away', '#be185d'),
    (v_home_team_4, v_season_b, 'Unreplayed Home', '#65a30d'),
    (v_away_team_4, v_season_b, 'Unreplayed Away', '#d97706');

  insert into public.players (season_id, team_id, pool_player_id, name)
  values
    (v_season_b, v_home_team, v_p1, 'Ace One'),
    (v_season_b, v_home_team, v_p2, 'Ace Two'),
    (v_season_b, v_away_team, v_p3, 'Challenger One'),
    (v_season_b, v_away_team, v_p4, 'Challenger Two');

  -- Round-robin match with NULL lineup arrays (resolves via public.players).
  insert into public.matches (
    id, season_id, home_team_id, away_team_id, round_number, status
  ) values (
    v_match_rr, v_season_b, v_home_team, v_away_team, 1, 'scheduled'
  );

  -- Explicit lineup match with reversed sides (home has lower global skill).
  insert into public.matches (
    id, season_id, home_team_id, away_team_id, round_number,
    home_pool_player_ids, away_pool_player_ids, status
  ) values (
    v_match_explicit, v_season_b, v_home_team_2, v_away_team_2, 2,
    array[v_p3, v_p4], array[v_p1, v_p2], 'scheduled'
  );

  -- Completed match whose global_rating_history pre-match snapshot differs from current global_skills.
  insert into public.matches (
    id, season_id, home_team_id, away_team_id, round_number,
    home_pool_player_ids, away_pool_player_ids, status, winner_team_id,
    home_score, away_score, result_recorded_at
  ) values (
    v_match_completed, v_season_b, v_home_team_3, v_away_team_3, 3,
    array[v_p3, v_p4], array[v_p1, v_p2], 'completed', v_home_team_3,
    11, 7, '2026-12-01T10:00:00Z'
  );

  -- Completed match with no global_rating_history rows (falls back to live skills on season RPC, omitted on ranked RPC).
  insert into public.matches (
    id, season_id, home_team_id, away_team_id, round_number,
    home_pool_player_ids, away_pool_player_ids, status, winner_team_id,
    home_score, away_score, result_recorded_at
  ) values (
    v_match_unreplayed, v_season_b, v_home_team_4, v_away_team_4, 4,
    array[v_p1, v_p2], array[v_p3, v_p4], 'completed', v_home_team_4,
    11, 5, '2026-12-02T10:00:00Z'
  );

  -- Pre-match global history for v_match_completed: p1=1700/130, p2=1650/130 vs p3=1450/150, p4=1400/150.
  -- Post-match rows differ, and current global_skills (1850/1750 vs 1400/1300) differ even further.
  insert into public.global_rating_history (sequence, pool_player_id, match_id, rating, rating_deviation, recorded_at)
  values
    (1, v_p1, null, 1700, 130, '2026-11-20T00:00:00Z'),
    (2, v_p2, null, 1650, 130, '2026-11-20T00:00:00Z'),
    (3, v_p3, null, 1450, 150, '2026-11-20T00:00:00Z'),
    (4, v_p4, null, 1400, 150, '2026-11-20T00:00:00Z'),
    (5, v_p3, v_match_completed, 1510, 140, '2026-12-01T10:00:00Z'),
    (6, v_p4, v_match_completed, 1460, 140, '2026-12-01T10:00:00Z'),
    (7, v_p1, v_match_completed, 1640, 125, '2026-12-01T10:00:00Z'),
    (8, v_p2, v_match_completed, 1590, 125, '2026-12-01T10:00:00Z');

  v_expected := public.duel_standard_normal_cdf(
    ((1850.0 + 1750.0) - (1400.0 + 1300.0))
    / sqrt(4.0 * 62500.0 + 4.0 * 120.0 * 120.0)
  );
  -- In v_match_completed, home (and winner) is [p3, p4] with pre-match 1450+1400 vs [p1, p2] 1700+1650.
  v_expected_pre := public.duel_standard_normal_cdf(
    ((1450.0 + 1400.0) - (1700.0 + 1650.0))
    / sqrt(4.0 * 62500.0 + 2.0 * 150.0 * 150.0 + 2.0 * 130.0 * 130.0)
  );
  perform set_config('app.expected_global_prob', v_expected::text, true);
  perform set_config('app.expected_pre_match_prob', v_expected_pre::text, true);

  -- Admin check
  select home_win_probability into v_actual
  from public.season_match_win_probabilities(v_season_b)
  where match_id = v_match_rr;

  if v_actual is null or abs(v_actual - v_expected) > 1e-12 then
    raise exception 'expected admin RR global probability %, got %', v_expected, v_actual;
  end if;

  select home_win_probability into v_actual
  from public.season_match_win_probabilities(v_season_b)
  where match_id = v_match_explicit;

  if v_actual is null or abs(v_actual - (1.0 - v_expected)) > 1e-12 then
    raise exception 'expected admin reversed global probability %, got %', 1.0 - v_expected, v_actual;
  end if;

  -- Completed match with global history uses exact pre-match snapshot (not live global_skills).
  select home_win_probability into v_actual
  from public.season_match_win_probabilities(v_season_b)
  where match_id = v_match_completed;

  if v_actual is null or abs(v_actual - v_expected_pre) > 1e-12 then
    raise exception 'expected pre-match season probability %, got %', v_expected_pre, v_actual;
  end if;

  -- Completed match without global history falls back to live effective_skills.
  select home_win_probability into v_actual
  from public.season_match_win_probabilities(v_season_b)
  where match_id = v_match_unreplayed;

  if v_actual is null or abs(v_actual - v_expected) > 1e-12 then
    raise exception 'expected live fallback probability %, got %', v_expected, v_actual;
  end if;

  -- ranked_match_win_probabilities returns pre-match winner probability only for replayed matches in that league.
  select winner_win_probability into v_actual
  from public.ranked_match_win_probabilities(v_league_b)
  where match_id = v_match_completed;

  if v_actual is null or abs(v_actual - v_expected_pre) > 1e-12 then
    raise exception 'expected admin ranked pre-match probability %, got %', v_expected_pre, v_actual;
  end if;

  select count(*) into v_count
  from public.ranked_match_win_probabilities(v_league_b)
  where match_id = v_match_unreplayed;

  if v_count <> 0 then
    raise exception 'unreplayed match should be omitted from ranked_match_win_probabilities';
  end if;

  select count(*) into v_count
  from public.ranked_match_win_probabilities(v_league_a);

  if v_count <> 0 then
    raise exception 'league A should not see league B ranked match probabilities';
  end if;
end;
$$;

-- Non-admin authenticated player can read computed probabilities, not global_skills.
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"81000000-0000-4000-8000-000000000002","app_metadata":{"role":"player"}}',
  true
);

do $$
declare
  v_league_b uuid := '81000000-0000-4000-8000-000000000020';
  v_season_b uuid := '81000000-0000-4000-8000-000000000021';
  v_match_rr uuid := '81000000-0000-4000-8000-000000000301';
  v_match_completed uuid := '81000000-0000-4000-8000-000000000303';
  v_expected double precision := current_setting('app.expected_global_prob')::double precision;
  v_expected_pre double precision := current_setting('app.expected_pre_match_prob')::double precision;
  v_actual double precision;
  v_leaked integer;
begin
  select home_win_probability into v_actual
  from public.season_match_win_probabilities(v_season_b)
  where match_id = v_match_rr;

  if v_actual is null or abs(v_actual - v_expected) > 1e-12 then
    raise exception 'expected player global probability %, got %', v_expected, v_actual;
  end if;

  select winner_win_probability into v_actual
  from public.ranked_match_win_probabilities(v_league_b)
  where match_id = v_match_completed;

  if v_actual is null or abs(v_actual - v_expected_pre) > 1e-12 then
    raise exception 'expected player ranked pre-match probability %, got %', v_expected_pre, v_actual;
  end if;

  select count(*) into v_leaked from public.global_skills;
  if v_leaked <> 0 then
    raise exception 'non-admin player could read % rows from global_skills', v_leaked;
  end if;

  select count(*) into v_leaked from public.global_rating_history;
  if v_leaked <> 0 then
    raise exception 'non-admin player could read % rows from global_rating_history', v_leaked;
  end if;
end;
$$;

-- Anonymous viewer can read computed probabilities, not global_skills or global_rating_history.
set local role anon;
select set_config('request.jwt.claims', '{}', true);

do $$
declare
  v_league_b uuid := '81000000-0000-4000-8000-000000000020';
  v_season_b uuid := '81000000-0000-4000-8000-000000000021';
  v_match_rr uuid := '81000000-0000-4000-8000-000000000301';
  v_match_completed uuid := '81000000-0000-4000-8000-000000000303';
  v_expected double precision := current_setting('app.expected_global_prob')::double precision;
  v_expected_pre double precision := current_setting('app.expected_pre_match_prob')::double precision;
  v_actual double precision;
begin
  select home_win_probability into v_actual
  from public.season_match_win_probabilities(v_season_b)
  where match_id = v_match_rr;

  if v_actual is null or abs(v_actual - v_expected) > 1e-12 then
    raise exception 'expected anon global probability %, got %', v_expected, v_actual;
  end if;

  select winner_win_probability into v_actual
  from public.ranked_match_win_probabilities(v_league_b)
  where match_id = v_match_completed;

  if v_actual is null or abs(v_actual - v_expected_pre) > 1e-12 then
    raise exception 'expected anon ranked pre-match probability %, got %', v_expected_pre, v_actual;
  end if;

  begin
    perform count(*) from public.global_skills;
    raise exception 'anon could query global_skills';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform count(*) from public.global_rating_history;
    raise exception 'anon could query global_rating_history';
  exception
    when insufficient_privilege then null;
  end;
end;
$$;

rollback;
