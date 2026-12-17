BEGIN;
DO $$
DECLARE
  league uuid := '11111111-1111-4111-8111-111111111111';
  rev bigint;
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
  PERFORM public.manage_ranked_season(league,1,rev,finals);
  PERFORM public.manage_ranked_season(league,2,rev,null);
  IF (SELECT scoring_version FROM public.ranked_seasons WHERE league_id=league AND number=2) IS DISTINCT FROM 'climb'
    THEN RAISE EXCEPTION 'New season did not receive the climb scoring version'; END IF;
  IF EXISTS (
    SELECT 1
    FROM public.league_players lp
    CROSS JOIN LATERAL (
      SELECT (openings ->> lp.pool_player_id::text)::numeric AS opening
      FROM public.ranked_seasons
      WHERE league_id = league AND number = 2
    ) o
    WHERE lp.league_id = league
      AND o.opening IS DISTINCT FROM LEAST(lp.rating::numeric - 50, 1400 + 0.5 * (lp.rating::numeric - 1500))
  ) THEN
    RAISE EXCEPTION 'New season openings did not use soft-compressed climb formula';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.ranked_seasons WHERE league_id=league AND number=1 AND ended_at IS NOT NULL AND final_rows=finals)
    THEN RAISE EXCEPTION 'Final standings lost'; END IF;
  BEGIN
    DELETE FROM public.ranked_seasons;
    RAISE EXCEPTION 'History is writable';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
