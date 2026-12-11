BEGIN;

DO $$
DECLARE
  league uuid := gen_random_uuid();
  target_season uuid := gen_random_uuid();
  prior_season uuid := gen_random_uuid();
  admin uuid := gen_random_uuid();
  admin_claims text := jsonb_build_object('sub', admin, 'app_metadata', jsonb_build_object('role', 'admin'))::text;
  players uuid[];
  seeds jsonb;
  home uuid := gen_random_uuid();
  away uuid := gen_random_uuid();
  fixture uuid;
  rotation uuid := gen_random_uuid();
  rotation_match uuid := gen_random_uuid();
  reset_request uuid := gen_random_uuid();
  delete_request uuid := gen_random_uuid();
  reset_preview jsonb;
  preview jsonb;
  result jsonb;
BEGIN
  INSERT INTO auth.users(id, email, raw_app_meta_data) VALUES (admin, 'season-delete@test.local', '{"role":"admin"}');
  PERFORM set_config('request.jwt.claims', admin_claims, true);
  SELECT array_agg(id ORDER BY n), jsonb_agg(jsonb_build_object('id', id, 'name', 'Player ' || n, 'is_new', true, 'initial_rating', 1500))
    INTO players, seeds FROM (SELECT n, gen_random_uuid() id FROM generate_series(1, 4) n) seeded;
  PERFORM public.create_league_atomic(league, 'delete-season-test', 'Delete season test', target_season, 'Unplayed season', seeds,
    jsonb_build_array(
      jsonb_build_object('id', home, 'name', 'Home', 'color', '#15803d', 'poolPlayerIds', players[1:2]),
      jsonb_build_object('id', away, 'name', 'Away', 'color', '#1d4ed8', 'poolPlayerIds', players[3:4])),
    jsonb_build_array(jsonb_build_object('home_team_id', home, 'away_team_id', away, 'round_number', 1)));
  INSERT INTO public.seasons(id, league_id, name, status) VALUES (prior_season, league, 'Archived season', 'archived');
  PERFORM public.replace_rotation_event_atomic(rotation, target_season, 'Draft rotation', 1, 1, 1,
    (SELECT jsonb_agg(jsonb_build_object('id', id, 'name', 'Rotation player ' || n, 'display_order', n))
      FROM unnest(players) WITH ORDINALITY AS entries(id, n)),
    jsonb_build_array(jsonb_build_object('id', rotation_match, 'sequence_number', 1,
      'team_a_player_1_id', players[1], 'team_a_player_2_id', players[2],
      'team_b_player_1_id', players[3], 'team_b_player_2_id', players[4])));

  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', gen_random_uuid())::text, true);
  BEGIN
    PERFORM public.season_deletion_preview(target_season);
    RAISE EXCEPTION 'Non-admin previewed a deletion';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.delete_unplayed_season(target_season, 'fingerprint', delete_request);
    RAISE EXCEPTION 'Non-admin deleted a season';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('request.jwt.claims', admin_claims, true);
  BEGIN
    DELETE FROM public.seasons WHERE id = target_season;
    RAISE EXCEPTION 'Direct season deletion bypassed review';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  IF (public.season_deletion_preview(prior_season)->>'canDelete')::boolean THEN
    RAISE EXCEPTION 'Archived season was eligible for deletion';
  END IF;

  -- Existing fixture reset still preserves season setup and returns its prior receipt on retry.
  reset_preview := public.season_match_deletion_preview(target_season);
  result := public.delete_unplayed_season_matches_and_bets(target_season, reset_preview->>'fingerprint', reset_request);
  IF (result->>'matchCount')::integer <> 1 OR NOT EXISTS (SELECT 1 FROM public.teams WHERE id = home) THEN
    RAISE EXCEPTION 'Fixture reset changed the whole season';
  END IF;
  INSERT INTO public.matches(season_id, home_team_id, away_team_id, round_number, home_pool_player_ids, away_pool_player_ids)
    VALUES (target_season, home, away, 1, players[1:2], players[3:4]) RETURNING id INTO fixture;

  BEGIN
    UPDATE public.matches SET status = 'forfeit', winner_team_id = home WHERE id = fixture;
    IF (public.season_deletion_preview(target_season)->>'canDelete')::boolean THEN
      RAISE EXCEPTION 'Season with a result was eligible for deletion';
    END IF;
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Rollback synthetic result';
  EXCEPTION WHEN no_data_found THEN NULL; END;
  BEGIN
    PERFORM public.start_rotation_match_atomic(rotation_match, 1, 0);
    IF (public.season_deletion_preview(target_season)->>'canDelete')::boolean THEN
      RAISE EXCEPTION 'Started rotation was eligible for deletion';
    END IF;
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Rollback started rotation';
  EXCEPTION WHEN no_data_found THEN NULL; END;

  EXECUTE 'RESET ROLE';
  INSERT INTO public.pickle_wallets(league_id, pool_player_id, balance)
    VALUES (league, players[1], 5000), (league, players[3], 5000);
  INSERT INTO public.pickle_bets(league_id, season_id, match_id, creator_id, acceptor_id, creator_side, home_team_id,
    away_team_id, home_ids, away_ids, creator_stake, acceptor_stake, state, creator_request, acceptor_request)
    VALUES (league, target_season, fixture, players[1], players[3], home, home, away,
      players[1:2], players[3:4], 1000, 2000, 'accepted', gen_random_uuid(), gen_random_uuid());

  EXECUTE 'SET LOCAL ROLE authenticated';
  preview := public.season_deletion_preview(target_season);
  IF (preview->>'releasedPoints')::numeric <> 3000 OR (preview->>'acceptedCount')::integer <> 1 THEN
    RAISE EXCEPTION 'Deletion preview omitted held stakes';
  END IF;
  UPDATE public.teams SET name = 'Renamed after review' WHERE id = home;
  BEGIN
    PERFORM public.delete_unplayed_season(target_season, preview->>'fingerprint', delete_request);
    RAISE EXCEPTION 'Stale season review passed';
  EXCEPTION WHEN serialization_failure THEN NULL; END;
  preview := public.season_deletion_preview(target_season);
  result := public.delete_unplayed_season(target_season, preview->>'fingerprint', delete_request);
  IF public.delete_unplayed_season(target_season, preview->>'fingerprint', delete_request) IS DISTINCT FROM result THEN
    RAISE EXCEPTION 'Season deletion retry lost its receipt';
  END IF;
  IF public.delete_unplayed_season_matches_and_bets(target_season, reset_preview->>'fingerprint', reset_request)->>'matchCount' <> '1' THEN
    RAISE EXCEPTION 'Earlier fixture reset lost its receipt';
  END IF;
  EXECUTE 'RESET ROLE';

  IF EXISTS (SELECT 1 FROM public.seasons WHERE id = target_season)
    OR EXISTS (SELECT 1 FROM public.matches WHERE season_id = target_season)
    OR EXISTS (SELECT 1 FROM public.pickle_bets WHERE season_id = target_season)
    OR EXISTS (SELECT 1 FROM public.teams WHERE season_id = target_season)
    OR EXISTS (SELECT 1 FROM public.players WHERE season_id = target_season)
    OR EXISTS (SELECT 1 FROM public.season_roster WHERE season_id = target_season)
    OR EXISTS (SELECT 1 FROM public.pickle_season_settings WHERE season_id = target_season)
    OR EXISTS (SELECT 1 FROM public.rotation_events WHERE id = rotation)
    OR EXISTS (SELECT 1 FROM public.rotation_players WHERE event_id = rotation)
    OR EXISTS (SELECT 1 FROM public.rotation_matches WHERE event_id = rotation) THEN
    RAISE EXCEPTION 'Season deletion left dependent rows';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.seasons WHERE id = prior_season)
    OR (SELECT count(*) FROM public.league_players WHERE league_id = league AND rating = 1500) <> 4
    OR (SELECT sum(balance) FROM public.pickle_wallets WHERE league_id = league) IS DISTINCT FROM 10000::numeric
    OR pickle_private.reserved(league, players[1]) <> 0 OR pickle_private.reserved(league, players[3]) <> 0 THEN
    RAISE EXCEPTION 'Season deletion affected other seasons, league players, or wallet accounting';
  END IF;

  INSERT INTO public.seasons(league_id, name, format) VALUES (league, 'Empty Team Duel', 'team_duel') RETURNING id INTO target_season;
  preview := public.season_deletion_preview(target_season);
  PERFORM public.delete_unplayed_season(target_season, preview->>'fingerprint', gen_random_uuid());
  IF EXISTS (SELECT 1 FROM public.seasons WHERE id = target_season) THEN
    RAISE EXCEPTION 'Empty Team Duel season survived deletion';
  END IF;
END $$;

SET CONSTRAINTS ALL IMMEDIATE;
ROLLBACK;
