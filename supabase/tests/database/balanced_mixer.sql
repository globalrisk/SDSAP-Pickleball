BEGIN;
INSERT INTO auth.users(id) VALUES ('cccccccc-cccc-cccc-cccc-cccccccccccc');
INSERT INTO auth.users(id,email,raw_app_meta_data) VALUES
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','mixer-bettor@test.local','{}'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','mixer-acceptor@test.local','{}');
SET LOCAL ROLE anon;
DO $$ BEGIN
  BEGIN
    PERFORM public.save_and_generate_mixer_plan_atomic(gen_random_uuid(),'{}',0,'');
    RAISE EXCEPTION 'Anonymous caller created a schedule';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc"}',true);
DO $$ BEGIN
  BEGIN
    PERFORM public.save_and_generate_mixer_plan_atomic(gen_random_uuid(),'{}',0,'');
    RAISE EXCEPTION 'Non-admin caller created a schedule';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('request.jwt.claims','{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","app_metadata":{"role":"admin"}}',true);
DO $$
DECLARE
  league uuid:=gen_random_uuid();
  season uuid:=gen_random_uuid();
  ids uuid[]:='{}';
  payload jsonb:='[]';
  plan jsonb;
  snapshot jsonb;
  revision bigint;
  fingerprint text;
  result jsonb;
  fixture public.matches;
  invalid jsonb;
  preview jsonb;
  prior uuid;
  prior_team uuid;
  bet uuid;
  admin_claims text:=current_setting('request.jwt.claims');
BEGIN
  FOR i IN 1..5 LOOP
    ids:=array_append(ids,gen_random_uuid());
    payload:=payload || jsonb_build_array(jsonb_build_object('id',ids[i],'name','Free Style '||i,'is_new',true,'initial_rating',1500));
  END LOOP;
  PERFORM public.create_league_atomic(league,'mixer-'||league,'Free Style test',season,'Session',payload,'[]','[]');
  PERFORM public.set_season_format_atomic(season,'mixer');
  UPDATE public.pickle_season_settings SET first_prize=3000,second_prize=2000,third_prize=1000 WHERE season_id=season;
  PERFORM public.save_season_roster_atomic(season,ids);
  snapshot:=public.league_duel_rating_snapshot(league);
  revision:=(snapshot->>'revision')::bigint;
  fingerprint:=snapshot->>'fingerprint';
  plan:=jsonb_build_object('version',1,'rosterIds',ids,'settings',jsonb_build_object('matchCount',2,'courtCount',1,
    'maxPartnerMeetings',1,'maxOpponentMeetings',2,'maxMatchProbability',0.5,'maxRatingDifference',0),
    'games',jsonb_build_array(
      jsonb_build_object('id',1,'round',1,'homePoolPlayerIds',ids[1:2],'awayPoolPlayerIds',ids[3:4]),
      jsonb_build_object('id',2,'round',2,'homePoolPlayerIds',ARRAY[ids[1],ids[3]],'awayPoolPlayerIds',ARRAY[ids[2],ids[5]])
    ));
  BEGIN
    PERFORM public.save_and_generate_mixer_plan_atomic(season,plan,revision-1,fingerprint);
    RAISE EXCEPTION 'Stale revision accepted';
  EXCEPTION WHEN serialization_failure THEN NULL; END;
  BEGIN
    PERFORM public.save_and_generate_mixer_plan_atomic(season,jsonb_set(plan,'{rosterIds,1}',to_jsonb(gen_random_uuid())),revision,fingerprint);
    RAISE EXCEPTION 'Foreign roster accepted';
  EXCEPTION WHEN serialization_failure THEN NULL; END;
  FOREACH invalid IN ARRAY ARRAY[
    jsonb_set(plan,'{version}','2'),
    plan - 'version',
    jsonb_set(plan,'{games,0,id}','9'),
    jsonb_set(plan,'{games,0,homePoolPlayerIds,0}',to_jsonb(gen_random_uuid())),
    jsonb_set(plan,'{games,1,round}','1'),
    jsonb_set(plan,'{games,1,awayPoolPlayerIds,1}',to_jsonb(ids[4])),
    jsonb_set(plan,'{settings,maxOpponentMeetings}','1'),
    jsonb_set(plan,'{settings,courtCount}','2'),
    jsonb_set(plan,'{games,1}',jsonb_build_object('id',2,'round',2,'homePoolPlayerIds',ids[1:2],'awayPoolPlayerIds',ids[4:5]))
  ] LOOP
    BEGIN
      PERFORM public.save_and_generate_mixer_plan_atomic(season,invalid,revision,fingerprint);
      RAISE EXCEPTION 'Invalid schedule accepted: %',invalid;
    EXCEPTION WHEN check_violation THEN NULL; END;
  END LOOP;
  -- Balanced appearance counts, but the second game reverses both teams.
  invalid := plan || jsonb_build_object('settings', jsonb_build_object('courtCount',1,'matchCount',6),
    'games', (SELECT jsonb_agg(jsonb_build_object('id',n,'round',n,'homePoolPlayerIds',h,'awayPoolPlayerIds',a) ORDER BY n)
      FROM (VALUES
        (1,ids[1:2],ids[3:4]),
        (2,ARRAY[ids[4],ids[3]],ARRAY[ids[2],ids[1]]),
        (3,ids[2:3],ids[4:5]),
        (4,ARRAY[ids[1],ids[3]],ids[4:5]),
        (5,ids[1:2],ids[4:5]),
        (6,ids[1:2],ARRAY[ids[3],ids[5]])
      ) games(n,h,a)));
  BEGIN
    PERFORM public.save_and_generate_mixer_plan_atomic(season,invalid,revision,fingerprint);
    RAISE EXCEPTION 'Reversed matchup accepted';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM NOT LIKE 'MIXER_DUPLICATE:%' THEN RAISE; END IF;
  END;
  IF EXISTS (SELECT 1 FROM public.teams WHERE season_id=season) THEN RAISE EXCEPTION 'Partial save'; END IF;
  result:=public.save_and_generate_mixer_plan_atomic(season,plan,revision,fingerprint);
  SET CONSTRAINTS ALL IMMEDIATE;
  SET CONSTRAINTS ALL DEFERRED;
  IF (result->>'count')::integer<>2 OR (SELECT count(*) FROM public.players WHERE season_id=season)<>5
    OR (SELECT count(*) FROM public.teams WHERE season_id=season)<>2 THEN RAISE EXCEPTION 'Invalid roster or matches'; END IF;
  BEGIN
    PERFORM public.save_and_generate_mixer_plan_atomic(season,plan,revision,fingerprint);
    RAISE EXCEPTION 'Duplicate generation allowed';
  EXCEPTION WHEN serialization_failure THEN NULL; END;
  SELECT * INTO STRICT fixture FROM public.matches WHERE season_id=season AND mixer_sequence_number=1;
  BEGIN
    UPDATE public.matches SET home_pool_player_ids=ARRAY[ids[5],ids[2]] WHERE id=fixture.id;
    RAISE EXCEPTION 'Direct lineup update allowed';
  EXCEPTION WHEN serialization_failure THEN NULL; END;
  BEGIN
    PERFORM public.replace_mixer_match_player(fixture.id,ids[1],ids[5],ids[1:2],ids[3:4],1,0);
    RAISE EXCEPTION 'Stale bet review accepted';
  EXCEPTION WHEN serialization_failure THEN NULL; END;
  PERFORM public.replace_mixer_match_player(fixture.id,ids[1],ids[5],ids[1:2],ids[3:4],0,0);
  IF (SELECT home_pool_player_ids FROM public.matches WHERE id=fixture.id) IS DISTINCT FROM ARRAY[ids[5],ids[2]]
    OR (SELECT mixer_plan FROM public.seasons WHERE id=season) IS DISTINCT FROM plan
    OR (SELECT mixer_lineup_revision FROM public.seasons WHERE id=season)<>1 THEN
    RAISE EXCEPTION 'Incorrect planned or actual players';
  END IF;
  BEGIN
    PERFORM public.archive_season_with_pickle_points(season);
    RAISE EXCEPTION 'Archived unfinished schedule';
  EXCEPTION WHEN check_violation THEN NULL; END;

  preview:=public.season_match_deletion_preview(season);
  PERFORM public.delete_unplayed_season_matches_and_bets(season,preview->>'fingerprint',gen_random_uuid());
  IF EXISTS(SELECT 1 FROM public.teams WHERE season_id=season)
    OR (SELECT mixer_plan FROM public.seasons WHERE id=season) IS NOT NULL THEN RAISE EXCEPTION 'Plan was not cleared'; END IF;
  PERFORM public.save_and_generate_mixer_plan_atomic(season,plan,revision,fingerprint);
  -- Seed real wallet credits from an unrelated historical award.
  EXECUTE 'RESET ROLE';
  INSERT INTO public.seasons(league_id,name,status) VALUES(league,'Earlier season','archived') RETURNING id INTO prior;
  INSERT INTO public.teams(season_id,name,color) VALUES(prior,'Previous winners','#15803d') RETURNING id INTO prior_team;
  INSERT INTO public.players(season_id,team_id,pool_player_id,name)
    SELECT prior,prior_team,id,name FROM public.player_pool WHERE id=ANY(ARRAY[ids[1],ids[3]]);
  INSERT INTO public.pickle_awards(season_id,league_id,awarded_by,receipt) VALUES(prior,league,auth.uid(),'{}');
  INSERT INTO public.pickle_allocations(season_id,pool_player_id,team_id,amount)
    VALUES(prior,ids[1],prior_team,1000),(prior,ids[3],prior_team,1000);
  PERFORM public.link_player_account(ids[1],'mixer-bettor@test.local');
  PERFORM public.link_player_account(ids[3],'mixer-acceptor@test.local');
  EXECUTE 'SET LOCAL ROLE authenticated';
  SELECT * INTO STRICT fixture FROM public.matches WHERE season_id=season AND mixer_sequence_number=1;
  PERFORM set_config('request.jwt.claims','{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"}',true);
  bet:=public.create_pickle_bet(fixture.id,fixture.home_team_id,1000,1000,gen_random_uuid());
  PERFORM set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}',true);
  PERFORM public.accept_pickle_bet(bet,gen_random_uuid());
  PERFORM set_config('request.jwt.claims',admin_claims,true);
  IF public.mixer_match_bet_count(fixture.id)<>1 THEN RAISE EXCEPTION 'Missing bet warning'; END IF;
  PERFORM public.replace_mixer_match_player(fixture.id,ids[4],ids[5],ids[1:2],ids[3:4],1,0);
  IF (SELECT state FROM public.pickle_bets WHERE id=bet) IS DISTINCT FROM 'void'
    OR public.mixer_match_bet_count(fixture.id)<>0
    OR (SELECT home_pool_player_ids FROM public.matches WHERE season_id=season AND mixer_sequence_number=2) IS DISTINCT FROM ARRAY[ids[1],ids[3]] THEN
    RAISE EXCEPTION 'Bet not voided or sibling match changed';
  END IF;
  -- Allow repeated substitution while preserving the original plan, and allow new bets on the revised lineup.
  PERFORM public.replace_mixer_match_player(fixture.id,ids[5],ids[4],ids[1:2],ARRAY[ids[3],ids[5]],0,1);
  IF (SELECT mixer_plan FROM public.seasons WHERE id=season) IS DISTINCT FROM plan
    OR (SELECT away_pool_player_ids FROM public.matches WHERE id=fixture.id) IS DISTINCT FROM ids[3:4] THEN
    RAISE EXCEPTION 'Repeated substitution corrupted original plan or lineup';
  END IF;
  BEGIN
    UPDATE public.matches SET status='completed',winner_team_id=home_team_id,home_score=11,away_score=6,
      result_recorded_at=now(),away_pool_player_ids=ARRAY[ids[3],ids[5]] WHERE id=fixture.id;
    RAISE EXCEPTION 'Stale result restored previous lineup';
  EXCEPTION WHEN serialization_failure THEN NULL; END;
  -- Allow creating a new bet on the revised lineup while open, then block substitution once settled.
  PERFORM set_config('request.jwt.claims','{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"}',true);
  bet:=public.create_pickle_bet(fixture.id,fixture.home_team_id,1000,1000,gen_random_uuid());
  PERFORM set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}',true);
  PERFORM public.accept_pickle_bet(bet,gen_random_uuid());
  PERFORM set_config('request.jwt.claims',admin_claims,true);
  UPDATE public.matches SET status='completed',winner_team_id=home_team_id,home_score=11,away_score=6,
    result_recorded_at=now() WHERE id=fixture.id;
  PERFORM public.confirm_pickle_settlement(fixture.id,(public.pickle_settlement_preview(fixture.id)->>'fingerprint'),0);
  BEGIN
    UPDATE public.matches SET status='scheduled',winner_team_id=NULL,home_score=NULL,away_score=NULL,
      result_recorded_at=NULL WHERE id=fixture.id;
    PERFORM public.replace_mixer_match_player(fixture.id,ids[4],ids[5],ids[1:2],ids[3:4],0,2);
    RAISE EXCEPTION 'Settled bet lineup allowed substitution';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE 'BET_%' AND SQLERRM NOT LIKE 'MIXER_%' THEN RAISE; END IF;
  END;
  UPDATE public.matches SET status='completed',winner_team_id=home_team_id,home_score=11,away_score=6,
    result_recorded_at=now() WHERE season_id=season AND status='scheduled';
  preview:=public.pickle_season_preview(season);
  BEGIN
    PERFORM public.archive_season_with_pickle_points(season,'stale');
    RAISE EXCEPTION 'Stale prizes accepted';
  EXCEPTION WHEN serialization_failure THEN NULL; END;
  PERFORM public.archive_season_with_pickle_points(season,preview->>'fingerprint');
  PERFORM public.archive_season_with_pickle_points(season,preview->>'fingerprint');
  IF (SELECT sum(amount) FROM public.pickle_allocations WHERE season_id=season) IS DISTINCT FROM 7000::numeric
    THEN RAISE EXCEPTION 'Wrong podium %',preview; END IF;
  IF (SELECT sum(amount) FROM public.pickle_transactions WHERE season_id=season AND kind='prize') IS DISTINCT FROM 7000::numeric
    THEN RAISE EXCEPTION 'Incorrect wallet credits'; END IF;
  BEGIN
    UPDATE public.matches SET home_score=12 WHERE season_id=season AND mixer_sequence_number=2;
    RAISE EXCEPTION 'Archived results changed';
  EXCEPTION WHEN check_violation THEN NULL; END;
  -- Verify round-robin 2-player team membership constraint was not weakened.
  DECLARE
    rr_season uuid:=gen_random_uuid();
    rr_team uuid:=gen_random_uuid();
  BEGIN
    INSERT INTO public.seasons(id,league_id,name,status,format) VALUES(rr_season,league,'RR Check','active','round_robin');
    BEGIN
      INSERT INTO public.teams(id,season_id,name,color) VALUES(rr_team,rr_season,'Solo Team','#15803d');
      INSERT INTO public.players(season_id,team_id,pool_player_id,name) VALUES(rr_season,rr_team,ids[1],'Free Style 1');
      SET CONSTRAINTS ALL IMMEDIATE;
      RAISE EXCEPTION 'Round-robin single-player team allowed';
    EXCEPTION WHEN check_violation THEN
      SET CONSTRAINTS ALL DEFERRED;
    END;
  END;
  SET CONSTRAINTS ALL IMMEDIATE;
END $$;
ROLLBACK;
