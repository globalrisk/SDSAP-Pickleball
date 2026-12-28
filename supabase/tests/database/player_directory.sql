BEGIN;
SET LOCAL ROLE authenticated;
DO $$
DECLARE
  src uuid := gen_random_uuid();
  dest uuid := gen_random_uuid();
  spare uuid := gen_random_uuid();
  league uuid := gen_random_uuid();
  season uuid := gen_random_uuid();
  actor uuid := gen_random_uuid();
BEGIN
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'app_metadata',jsonb_build_object('role','player'))::text,true);
  BEGIN
    PERFORM public.manage_directory_player(src,'Alex','delete');
    RAISE EXCEPTION 'Non-admin succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'app_metadata',jsonb_build_object('role','admin'))::text,true);
  PERFORM public.create_league_atomic(league,'directory-test','Directory',season,'Season',
    jsonb_build_array(jsonb_build_object('id',src,'name','Alex','is_new',true,'initial_rating',1610)), '[]','[]');
  -- Reproduce a pre-migration membership with a custom prior to exercise merge preservation.
  UPDATE public.league_players SET initial_rating=1610, rating=1610 WHERE pool_player_id=src;
  UPDATE public.rating_history SET rating=1610 WHERE pool_player_id=src;
  PERFORM public.save_season_roster_atomic(season,ARRAY[src]);
  INSERT INTO public.player_pool(id,name,status) VALUES (dest,'Alex','active'),(spare,'Unused','active');
  BEGIN
    PERFORM public.manage_directory_player(src,'Alex','merge',dest,'Wrong');
    RAISE EXCEPTION 'Accepted outdated destination';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'PLAYER_CHANGED' THEN RAISE; END IF; END;

  PERFORM public.manage_directory_player(src,'Alex','merge',dest,'Alex');
  ASSERT NOT EXISTS (SELECT FROM public.player_pool WHERE id = src);
  ASSERT EXISTS (SELECT FROM public.league_players WHERE pool_player_id = dest AND initial_rating = 1610);
  ASSERT EXISTS (SELECT FROM public.rating_history WHERE pool_player_id = dest AND rating = 1610);
  ASSERT EXISTS (SELECT FROM public.season_roster WHERE pool_player_id = dest);
  PERFORM public.manage_directory_player(dest,'Alex','archive');
  ASSERT EXISTS (SELECT FROM public.player_pool WHERE id = dest AND status = 'archived');
  ASSERT EXISTS (SELECT FROM public.league_players WHERE pool_player_id = dest AND status = 'inactive');
  BEGIN
    UPDATE public.league_players SET status = 'active' WHERE pool_player_id = dest;
    RAISE EXCEPTION 'Reactivated archived membership';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'PLAYER_ARCHIVED' THEN RAISE; END IF; END;
  PERFORM public.manage_directory_player(dest,'Alex','restore');
  ASSERT EXISTS (SELECT FROM public.player_pool WHERE id = dest AND status = 'active');
  UPDATE public.seasons SET status = 'archived' WHERE id = season;
  BEGIN
    PERFORM public.manage_directory_player(dest,'Alex','delete');
    RAISE EXCEPTION 'Deleted historical profile';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'PLAYER_HISTORY' THEN RAISE; END IF; END;
  ASSERT EXISTS (SELECT FROM public.season_roster WHERE pool_player_id = dest);
  PERFORM public.manage_directory_player(spare,'Unused','delete');
  ASSERT NOT EXISTS (SELECT FROM public.player_pool WHERE id = spare);
END $$;
ROLLBACK;
