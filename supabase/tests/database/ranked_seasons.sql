BEGIN;
DO $$
DECLARE
  league uuid := '11111111-1111-4111-8111-111111111111';
  other uuid := gen_random_uuid();
  founder uuid := gen_random_uuid();
  entrant uuid := gen_random_uuid();
  rev bigint;
  global_rev bigint;
  finals jsonb;
BEGIN
  SELECT revision INTO STRICT rev FROM public.rating_state WHERE league_id=league;
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claims','{}',true);
  BEGIN
    PERFORM public.manage_ranked_season(league,1,rev,null);
    RAISE EXCEPTION 'Non-admin started season';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',gen_random_uuid(),'app_metadata',jsonb_build_object('role','admin'))::text,true);
  PERFORM public.manage_ranked_season(league,1,rev,null);
  PERFORM public.create_league_atomic(other,'ranked-second','Second',gen_random_uuid(),'Season',
    jsonb_build_array(jsonb_build_object('id',founder,'name','Founder','is_new',true,'initial_rating',1990)), '[]','[]');
  IF NOT (SELECT equal_ranked_start FROM public.leagues WHERE id=other) THEN
    RAISE EXCEPTION 'New league did not enable ranked mode';
  END IF;
  PERFORM public.manage_ranked_season(other,1,(SELECT revision FROM public.rating_state WHERE league_id=other),null);
  INSERT INTO public.player_pool(id,name,status) VALUES (entrant,'Late entrant','active');
  PERFORM public.add_existing_player_to_league(other,entrant,1950);
  IF (SELECT count(*) FROM public.league_players lp JOIN public.rating_history h USING (league_id,pool_player_id)
      WHERE lp.league_id=other AND lp.rating=1500 AND lp.initial_rating=1500 AND lp.rating_deviation=275
        AND h.rating=1500 AND h.rating_deviation=275 AND h.match_id IS NULL) <> 2 THEN
    RAISE EXCEPTION 'Founder and late entrant did not receive equal local priors';
  END IF;
  IF (SELECT (openings->>founder::text)::numeric FROM public.ranked_seasons
      WHERE league_id=other AND number=1) IS DISTINCT FROM 1300 THEN
    RAISE EXCEPTION 'New league opening was not 1300 RP';
  END IF;
  BEGIN
    PERFORM public.manage_ranked_season(league,2,rev,null);
    RAISE EXCEPTION 'Overlapping seasons';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'A season is already open%' THEN RAISE; END IF;
  END;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',pool_player_id,'ranked',jsonb_build_object('q',1,'rp',rating-100))),'[]')
    INTO finals FROM public.league_players WHERE league_id=league;
  BEGIN
    PERFORM public.manage_ranked_season(league,1,rev+1,finals);
    RAISE EXCEPTION 'Stale preview accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'Results changed%' THEN RAISE; END IF;
  END;
  SELECT revision INTO STRICT global_rev FROM public.global_rating_state WHERE singleton;
  BEGIN
    PERFORM public.manage_ranked_season(league,1,rev,finals,global_rev+1);
    RAISE EXCEPTION 'Stale global preview accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'Results changed%' THEN RAISE; END IF;
  END;
  PERFORM public.manage_ranked_season(league,1,rev,finals,global_rev);
  PERFORM public.manage_ranked_season(league,2,rev,null);
  IF NOT EXISTS(SELECT FROM public.ranked_seasons WHERE league_id=other AND number=1 AND ended_at IS NULL)
    THEN RAISE EXCEPTION 'Other league season changed'; END IF;
  IF (SELECT scoring_version FROM public.ranked_seasons WHERE league_id=league AND number=2) IS DISTINCT FROM 'balanced'
    THEN RAISE EXCEPTION 'New season did not receive the balanced scoring version'; END IF;
  IF EXISTS (
    SELECT 1
    FROM public.league_players lp
    CROSS JOIN LATERAL (
      SELECT (openings ->> lp.pool_player_id::text)::numeric AS opening
      FROM public.ranked_seasons
      WHERE league_id = league AND number = 2
    ) o
    WHERE lp.league_id = league
      AND o.opening IS DISTINCT FROM LEAST(lp.rating::numeric - 50, 1300 + 0.5 * (lp.rating::numeric - 1500))
  ) THEN
    RAISE EXCEPTION 'New season openings did not use soft-compressed balanced formula';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.ranked_seasons WHERE league_id=league AND number=1 AND ended_at IS NOT NULL AND final_rows=finals)
    THEN RAISE EXCEPTION 'Final standings lost'; END IF;
  BEGIN
    DELETE FROM public.ranked_seasons;
    RAISE EXCEPTION 'History is writable';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
