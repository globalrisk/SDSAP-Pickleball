-- One prediction source for the browser, solver, snapshot and save-time checks.
-- Keep identity, status and roster membership local. New players may not have
-- a replay row yet. Preserve local estimates during the initial backfill.
CREATE FUNCTION public.balancing_players(p_league_id uuid DEFAULT NULL)
RETURNS TABLE(league_id uuid, pool_player_id uuid, status text, created_at timestamptz,
  initial_rating double precision, volatility double precision, rating double precision,
  rating_deviation double precision, player_pool jsonb)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF (auth.jwt()->'app_metadata'->>'role') IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Only admins may read balancing estimates' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
SELECT lp.league_id, lp.pool_player_id, lp.status, lp.created_at,
       lp.initial_rating, lp.volatility,
       coalesce(skill.rating,
         CASE WHEN state.initialized OR seed.initial_rating <> lp.initial_rating
              THEN seed.initial_rating ELSE lp.rating END) AS rating,
       coalesce(skill.rating_deviation,
         CASE WHEN state.initialized OR seed.initial_rating <> lp.initial_rating
              THEN 275 ELSE lp.rating_deviation END) AS rating_deviation, jsonb_build_object('id',p.id,'name',p.name,'avatar_url',p.avatar_url,'created_at',p.created_at)
FROM public.league_players lp
JOIN public.player_pool p ON p.id = lp.pool_player_id
JOIN public.global_rating_seeds seed ON seed.pool_player_id = lp.pool_player_id
CROSS JOIN public.global_rating_state state
LEFT JOIN public.global_skills skill ON skill.pool_player_id = lp.pool_player_id
WHERE p_league_id IS NULL OR lp.league_id = p_league_id;
END $$;
REVOKE ALL ON FUNCTION public.balancing_players(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.balancing_players(uuid) TO authenticated;

-- Retain the original validator bodies, permissions and argument defaults.
-- These functions read league_players only for lineup membership and ratings.
-- No changes to historical fixtures or persisted squads.
DO $migration$
DECLARE
  target regprocedure;
  definition text;
BEGIN
  FOREACH target IN ARRAY ARRAY[
    'public.league_duel_rating_snapshot(uuid)'::regprocedure,
    'public.league_duel_roster_tiers(uuid)'::regprocedure,
    'public.validate_league_duel_legacy_draft_ratings(uuid)'::regprocedure,
    'public.validate_flexible_duel_plan(uuid,jsonb,boolean)'::regprocedure,
    'pickle_private.validate_mixer_plan(uuid,jsonb)'::regprocedure,
    'public.save_league_duel_draft_atomic(uuid,jsonb,bigint,text,text)'::regprocedure,
    'public.generate_league_duel_matches_atomic(uuid,jsonb,bigint,text,text)'::regprocedure
  ] LOOP
    definition := pg_get_functiondef(target);
    IF position('public.league_players' IN definition) = 0 THEN
      RAISE EXCEPTION 'Unexpected balancing source in %', target;
    END IF;
    EXECUTE replace(definition, 'public.league_players', 'public.balancing_players()');
  END LOOP;

  -- Serialize draft validation against cross-league replay, taking the league
  -- lock first as in replace_ratings_atomic. Mixer also locks membership rows,
  -- which must remain a lock on the underlying table rather than on the view.
  FOREACH target IN ARRAY ARRAY[
    'public.save_league_duel_draft_atomic(uuid,jsonb,bigint,text,text)'::regprocedure,
    'public.generate_league_duel_matches_atomic(uuid,jsonb,bigint,text,text)'::regprocedure,
    'public.save_league_duel_plan_atomic(uuid,jsonb,text[],bigint,text,text,text[])'::regprocedure,
    'public.save_and_generate_mixer_plan_atomic(uuid,jsonb,bigint,text,text)'::regprocedure
  ] LOOP
    definition := pg_get_functiondef(target);
    IF position('PERFORM 1 FROM public.rating_state' IN definition) = 0
       OR position('PERFORM pg_advisory_xact_lock(hashtextextended(''league_season_setup:' IN definition) = 0 THEN
      RAISE EXCEPTION 'Unexpected setup lock in %', target;
    END IF;
    EXECUTE replace(definition,
      'PERFORM pg_advisory_xact_lock(hashtextextended(''league_season_setup:',
      'PERFORM 1 FROM public.global_rating_state WHERE singleton FOR SHARE;
  PERFORM pg_advisory_xact_lock(hashtextextended(''league_season_setup:');
  END LOOP;
END $migration$;
