-- Decouple league starting Elo (always 1500 for new memberships) from a new
-- player's initial Global TrueSkill seed (800..2500, default 1500, fixed rd 275).
-- Existing historical league_players.initial_rating rows remain untouched.

CREATE OR REPLACE FUNCTION pickle_private.record_global_seed(
  p_pool_player_id uuid,
  p_initial_rating double precision
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT (
    coalesce(auth.jwt()->'app_metadata'->>'role', '') = 'admin'
    OR current_setting('role', true) = 'service_role'
    OR (
      coalesce(current_setting('role', true), 'none') IN ('none', '')
      AND EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = session_user AND rolsuper)
    )
  ) THEN
    RAISE EXCEPTION 'Only admins may set global rating seeds' USING ERRCODE = '42501';
  END IF;

  IF p_initial_rating IS NULL OR NOT (p_initial_rating BETWEEN 800 AND 2500) THEN
    RAISE EXCEPTION 'Starting rating must be between 800 and 2500';
  END IF;

  INSERT INTO public.global_rating_seeds (pool_player_id, initial_rating)
  VALUES (p_pool_player_id, round(p_initial_rating))
  ON CONFLICT (pool_player_id) DO NOTHING;

  IF FOUND THEN
    UPDATE public.global_rating_state SET revision = revision + 1 WHERE singleton;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION pickle_private.record_global_seed(uuid, double precision)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION pickle_private.record_global_seed(uuid, double precision)
  TO authenticated;

CREATE OR REPLACE FUNCTION pickle_private.bump_global_revision_on_seed_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.global_rating_state SET revision = revision + 1 WHERE singleton;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION pickle_private.bump_global_revision_on_seed_delete()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS bump_global_revision_on_seed_delete ON public.global_rating_seeds;
CREATE TRIGGER bump_global_revision_on_seed_delete
  AFTER DELETE ON public.global_rating_seeds
  FOR EACH STATEMENT EXECUTE FUNCTION pickle_private.bump_global_revision_on_seed_delete();

-- Create a shared player identity with an admin-seeded Global Elo while keeping
-- the public player_pool table at neutral defaults (1500/275/0).
CREATE OR REPLACE FUNCTION public.create_shared_player(
  p_name text,
  p_global_initial_rating double precision DEFAULT 1500
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_name text := btrim(coalesce(p_name, ''));
  v_player_id uuid;
BEGIN
  IF NOT (
    coalesce(auth.jwt()->'app_metadata'->>'role', '') = 'admin'
    OR current_setting('role', true) = 'service_role'
    OR (
      coalesce(current_setting('role', true), 'none') IN ('none', '')
      AND EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = session_user AND rolsuper)
    )
  ) THEN
    RAISE EXCEPTION 'Only admins may create players' USING ERRCODE = '42501';
  END IF;

  IF v_name = '' OR char_length(v_name) > 120 THEN
    RAISE EXCEPTION 'Player name must contain between 1 and 120 characters.';
  END IF;

  IF p_global_initial_rating IS NULL OR NOT (p_global_initial_rating BETWEEN 800 AND 2500) THEN
    RAISE EXCEPTION 'Starting rating must be between 800 and 2500';
  END IF;

  INSERT INTO public.player_pool (
    name, status, rating, rating_deviation, volatility, initial_rating
  ) VALUES (
    v_name, 'active', 1500, 275, 0, 1500
  )
  RETURNING id INTO v_player_id;

  PERFORM pickle_private.record_global_seed(v_player_id, p_global_initial_rating);

  RETURN v_player_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_shared_player(text, double precision)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_shared_player(text, double precision)
  TO authenticated;

-- Atomically create a new player with a Global Elo seed and enroll them in a
-- league starting at 1500 local Elo.
CREATE OR REPLACE FUNCTION public.create_league_player(
  p_league_id uuid,
  p_name text,
  p_global_initial_rating double precision DEFAULT 1500
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_player_id uuid;
  v_result jsonb;
BEGIN
  IF NOT (
    coalesce(auth.jwt()->'app_metadata'->>'role', '') = 'admin'
    OR current_setting('role', true) = 'service_role'
    OR (
      coalesce(current_setting('role', true), 'none') IN ('none', '')
      AND EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = session_user AND rolsuper)
    )
  ) THEN
    RAISE EXCEPTION 'Only admins may create players' USING ERRCODE = '42501';
  END IF;

  v_player_id := public.create_shared_player(p_name, p_global_initial_rating);
  PERFORM public.add_existing_player_to_league(p_league_id, v_player_id, 1500);

  SELECT jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'avatar_url', p.avatar_url,
    'created_at', p.created_at
  )
  INTO STRICT v_result
  FROM public.player_pool p
  WHERE p.id = v_player_id;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.create_league_player(uuid, text, double precision)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_league_player(uuid, text, double precision)
  TO authenticated;

-- Every newly created league membership always starts at 1500 local Elo (rd 275).
-- Newly created players in p_players can provide global_initial_rating (or legacy
-- initial_rating) to seed global_rating_seeds without changing their 1500 local start.
CREATE OR REPLACE FUNCTION public.create_league_atomic(
  p_league_id uuid,
  p_slug text,
  p_name text,
  p_season_id uuid,
  p_season_name text,
  p_players jsonb,
  p_teams jsonb,
  p_matches jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  player_payload jsonb;
  player_id uuid;
  player_name text;
  global_initial_rating double precision;
  is_new boolean;
  player_sequence integer := 0;
BEGIN
  IF btrim(p_name) = '' OR btrim(p_season_name) = '' THEN
    RAISE EXCEPTION 'League and season names are required';
  END IF;

  IF jsonb_typeof(p_players) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Players must be an array';
  END IF;
  IF jsonb_typeof(p_teams) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Teams must be an array';
  END IF;
  IF jsonb_typeof(p_matches) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Matches must be an array';
  END IF;

  IF jsonb_array_length(p_teams) > 0
    AND jsonb_array_length(p_players) < 4 THEN
    RAISE EXCEPTION 'A league with teams needs at least four players';
  END IF;
  IF jsonb_array_length(p_teams) = 1 THEN
    RAISE EXCEPTION 'A league with teams needs at least two teams';
  END IF;
  IF jsonb_array_length(p_matches) > 0
    AND jsonb_array_length(p_teams) = 0 THEN
    RAISE EXCEPTION 'Matches cannot be created before teams';
  END IF;

  INSERT INTO public.leagues (id, slug, name)
  VALUES (p_league_id, lower(btrim(p_slug)), btrim(p_name));
  INSERT INTO public.seasons (id, league_id, name, status)
  VALUES (p_season_id, p_league_id, btrim(p_season_name), 'active');
  INSERT INTO public.rating_state (league_id, revision)
  VALUES (p_league_id, 0);

  FOR player_payload IN SELECT value FROM jsonb_array_elements(p_players)
  LOOP
    player_id := (player_payload->>'id')::uuid;
    player_name := btrim(coalesce(player_payload->>'name', ''));
    is_new := coalesce((player_payload->>'is_new')::boolean, false);

    IF is_new THEN
      IF player_name = '' OR char_length(player_name) > 120 THEN
        RAISE EXCEPTION 'Player name cannot be empty';
      END IF;
      IF player_payload ? 'global_initial_rating' THEN
        global_initial_rating := (player_payload->>'global_initial_rating')::double precision;
        IF global_initial_rating IS NULL OR NOT (global_initial_rating BETWEEN 800 AND 2500) THEN
          RAISE EXCEPTION 'Starting rating must be between 800 and 2500';
        END IF;
        global_initial_rating := round(global_initial_rating);
      ELSE
        global_initial_rating := round(least(
          2500,
          greatest(800, coalesce((player_payload->>'initial_rating')::double precision, 1500))
        ));
      END IF;

      INSERT INTO public.player_pool (
        id, name, status, rating, rating_deviation, volatility, initial_rating
      ) VALUES (
        player_id, player_name, 'active', 1500, 275, 0, 1500
      );
      PERFORM pickle_private.record_global_seed(player_id, global_initial_rating);
    ELSIF NOT EXISTS (
      SELECT 1 FROM public.player_pool WHERE id = player_id
    ) THEN
      RAISE EXCEPTION 'Shared player % was not found', player_id;
    END IF;

    INSERT INTO public.league_players (
      league_id, pool_player_id, status, rating,
      rating_deviation, volatility, initial_rating
    ) VALUES (
      p_league_id, player_id, 'active', 1500, 275, 0, 1500
    );

    INSERT INTO public.rating_history (
      league_id, pool_player_id, match_id, rating,
      rating_deviation, sequence, recorded_at
    ) VALUES (
      p_league_id, player_id, null, 1500,
      275, player_sequence, now()
    );
    player_sequence := player_sequence + 1;
  END LOOP;

  IF jsonb_array_length(p_teams) > 0 THEN
    PERFORM public.save_season_teams_atomic(p_season_id, p_teams);
  END IF;
  IF jsonb_array_length(p_matches) > 0 THEN
    PERFORM public.create_season_matches_atomic(p_season_id, p_matches);
  END IF;

  RETURN jsonb_build_object(
    'league_id', p_league_id,
    'season_id', p_season_id,
    'slug', lower(btrim(p_slug))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_league_atomic(
  uuid, text, text, uuid, text, jsonb, jsonb, jsonb
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_league_atomic(
  uuid, text, text, uuid, text, jsonb, jsonb, jsonb
) TO authenticated;

-- Link an existing shared player identity to a league. Local league Elo always
-- starts at 1500 (rd 275); existing global seeds and skills remain untouched.
CREATE OR REPLACE FUNCTION public.add_existing_player_to_league(
  p_league_id uuid,
  p_pool_player_id uuid,
  p_initial_rating double precision DEFAULT 1500
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  next_sequence integer;
BEGIN
  IF p_initial_rating IS NULL
    OR NOT (p_initial_rating BETWEEN 800 AND 2500) THEN
    RAISE EXCEPTION 'Starting rating must be between 800 and 2500';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.player_pool
    WHERE id = p_pool_player_id
  ) THEN
    RAISE EXCEPTION 'Shared player % was not found', p_pool_player_id;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.league_players
    WHERE league_id = p_league_id
      AND pool_player_id = p_pool_player_id
  ) THEN
    RAISE EXCEPTION 'Player is already in this league';
  END IF;

  -- Lock and advance the league rating revision so a concurrent rating rebuild
  -- cannot commit using a roster snapshot from before this membership existed.
  UPDATE public.rating_state
  SET revision = revision + 1
  WHERE league_id = p_league_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'League % was not found', p_league_id;
  END IF;

  SELECT coalesce(max(sequence), -1) + 1
  INTO next_sequence
  FROM public.rating_history
  WHERE league_id = p_league_id;

  INSERT INTO public.league_players (
    league_id,
    pool_player_id,
    status,
    rating,
    rating_deviation,
    volatility,
    initial_rating
  ) VALUES (
    p_league_id,
    p_pool_player_id,
    'active',
    1500,
    275,
    0,
    1500
  );

  INSERT INTO public.rating_history (
    league_id,
    pool_player_id,
    match_id,
    rating,
    rating_deviation,
    sequence,
    recorded_at
  ) VALUES (
    p_league_id,
    p_pool_player_id,
    null,
    1500,
    275,
    next_sequence,
    now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.add_existing_player_to_league(uuid, uuid, double precision)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_existing_player_to_league(uuid, uuid, double precision)
  TO authenticated;

-- Preserve source global seed on directory merge when destination has no seed yet.
CREATE OR REPLACE FUNCTION public.manage_directory_player(
  p_id uuid, p_name text, p_action text, p_keep uuid DEFAULT NULL, p_keep_name text DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  profile public.player_pool;
BEGIN
  PERFORM pickle_private.require_admin();
  IF p_action IS NULL OR p_action NOT IN ('delete','archive','restore','merge')
    OR (p_action = 'merge') <> (p_keep IS NOT NULL) OR p_keep = p_id
  THEN RAISE EXCEPTION 'PLAYER_INVALID'; END IF;

  -- Lock both identities in deterministic order before checking any references.
  PERFORM id FROM public.player_pool WHERE id IN (p_id,p_keep) ORDER BY id FOR UPDATE;
  SELECT * INTO profile FROM public.player_pool WHERE id = p_id;
  IF NOT FOUND OR profile.name IS DISTINCT FROM p_name
    OR (profile.status = 'archived') <> (p_action = 'restore')
    OR (p_keep IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.player_pool WHERE id = p_keep AND name = p_keep_name AND status <> 'archived'
    )) THEN RAISE EXCEPTION 'PLAYER_CHANGED'; END IF;

  IF p_action = 'restore' THEN
    UPDATE public.player_pool SET status = 'active' WHERE id = p_id;
    RETURN;
  END IF;

  PERFORM 1 FROM public.league_players WHERE pool_player_id IN (p_id,p_keep)
    ORDER BY league_id, pool_player_id FOR UPDATE;
  IF p_action = 'archive' THEN
    IF EXISTS (SELECT 1 FROM public.players p JOIN public.seasons s ON s.id = p.season_id
      JOIN public.leagues l ON l.id = s.league_id
      WHERE p.pool_player_id = p_id AND s.status = 'active' AND l.status = 'active')
    THEN RAISE EXCEPTION 'PLAYER_ON_TEAM'; END IF;
    UPDATE public.league_players SET status = 'inactive' WHERE pool_player_id = p_id;
    UPDATE public.player_pool SET status = 'archived' WHERE id = p_id;
    RETURN;
  END IF;

  -- Never rewrite snapshots or cascade away ratings, accounts or financial records.
  IF EXISTS (SELECT 1 FROM public.player_accounts WHERE pool_player_id = p_id)
    THEN RAISE EXCEPTION 'PLAYER_LINKED'; END IF;
  IF EXISTS (SELECT 1 FROM public.players WHERE pool_player_id = p_id)
    OR EXISTS (SELECT 1 FROM public.rating_history h JOIN public.league_players l USING (league_id,pool_player_id)
      WHERE pool_player_id = p_id GROUP BY league_id
      HAVING count(*) > 1 OR bool_or(h.match_id IS NOT NULL OR h.rating <> l.initial_rating))
    OR EXISTS (SELECT 1 FROM public.team_duel_event_players WHERE pool_player_id = p_id)
    OR EXISTS (SELECT 1 FROM public.team_duel_squad_members WHERE pool_player_id = p_id)
    OR EXISTS (SELECT 1 FROM player_skills_private.ratings WHERE p_id IN (target_id,rater_id))
    OR EXISTS (SELECT 1 FROM public.matches WHERE p_id = ANY(home_pool_player_ids)
      OR p_id = ANY(away_pool_player_ids) OR p_id = ANY(duel_planned_home_pool_player_ids)
      OR p_id = ANY(duel_planned_away_pool_player_ids))
    OR EXISTS (SELECT 1 FROM public.pickle_bets WHERE p_id = ANY(home_ids) OR p_id = ANY(away_ids))
    OR EXISTS (SELECT 1 FROM public.season_roster r JOIN public.seasons s ON s.id = r.season_id
      WHERE r.pool_player_id = p_id AND s.status = 'archived')
    THEN RAISE EXCEPTION 'PLAYER_HISTORY'; END IF;

  IF p_action = 'merge' THEN
    -- Existing destination global seed, memberships, badges and ratings take precedence.
    INSERT INTO public.global_rating_seeds (pool_player_id, initial_rating)
    SELECT p_keep, initial_rating
      FROM public.global_rating_seeds WHERE pool_player_id = p_id
      ON CONFLICT (pool_player_id) DO NOTHING;
    IF FOUND THEN
      UPDATE public.global_rating_state SET revision = revision + 1 WHERE singleton;
    END IF;
    WITH added AS (
      INSERT INTO public.league_players
        (league_id,pool_player_id,status,rating,rating_deviation,volatility,initial_rating,created_at,badge)
      SELECT league_id,p_keep,status,rating,rating_deviation,volatility,initial_rating,created_at,badge
        FROM public.league_players WHERE pool_player_id = p_id
        ON CONFLICT (league_id,pool_player_id) DO NOTHING RETURNING league_id
    )
    UPDATE public.rating_history SET pool_player_id = p_keep
      WHERE pool_player_id = p_id AND league_id IN (SELECT league_id FROM added);
    IF EXISTS (SELECT 1 FROM public.season_roster r JOIN public.league_players l USING (league_id)
      WHERE r.pool_player_id = p_id AND l.pool_player_id = p_keep AND l.status = 'inactive')
      THEN RAISE EXCEPTION 'PLAYER_INACTIVE'; END IF;
    INSERT INTO public.season_roster (season_id,league_id,pool_player_id,created_at)
      SELECT season_id,league_id,p_keep,created_at FROM public.season_roster WHERE pool_player_id = p_id
      ON CONFLICT (season_id,pool_player_id) DO NOTHING;
  END IF;
  DELETE FROM public.player_pool WHERE id = p_id;
EXCEPTION WHEN foreign_key_violation THEN
  RAISE EXCEPTION 'PLAYER_HISTORY';
END $$;
REVOKE ALL ON FUNCTION public.manage_directory_player(uuid,text,text,uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.manage_directory_player(uuid,text,text,uuid,text) TO authenticated;
