-- Global admin-granted holiday themes and player theme preferences.
-- Grants belong to shared player identities (`player_pool`) and persist until revoked by an admin.
-- All reads and writes go through audited RPCs with RLS enforced on both tables.

CREATE TABLE public.player_holiday_theme_grants (
  pool_player_id uuid NOT NULL REFERENCES public.player_pool(id) ON DELETE CASCADE,
  theme_key text NOT NULL CHECK (theme_key ~ '^[a-z0-9_]{1,40}$'),
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (pool_player_id, theme_key)
);

CREATE INDEX player_holiday_theme_grants_theme_key_idx
  ON public.player_holiday_theme_grants (theme_key);

CREATE INDEX player_holiday_theme_grants_granted_by_idx
  ON public.player_holiday_theme_grants (granted_by)
  WHERE granted_by IS NOT NULL;

CREATE TABLE public.player_holiday_theme_preferences (
  pool_player_id uuid PRIMARY KEY REFERENCES public.player_pool(id) ON DELETE CASCADE,
  active_theme_key text CHECK (active_theme_key IS NULL OR active_theme_key ~ '^[a-z0-9_]{1,40}$'),
  reduced_effects boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.player_holiday_theme_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_holiday_theme_grants FORCE ROW LEVEL SECURITY;
ALTER TABLE public.player_holiday_theme_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_holiday_theme_preferences FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.player_holiday_theme_grants FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.player_holiday_theme_preferences FROM PUBLIC, anon, authenticated;

CREATE FUNCTION pickle_private.get_my_holiday_theme_state()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_player_id uuid := pickle_private.player_id();
  v_grants text[] := ARRAY[]::text[];
  v_active_theme text := NULL;
  v_reduced_effects boolean := false;
BEGIN
  IF v_player_id IS NULL THEN
    RETURN jsonb_build_object(
      'playerId', NULL,
      'grantedThemes', '[]'::jsonb,
      'activeTheme', NULL,
      'reducedEffects', false
    );
  END IF;

  SELECT COALESCE(array_agg(g.theme_key ORDER BY g.granted_at ASC, g.theme_key ASC), ARRAY[]::text[])
  INTO v_grants
  FROM public.player_holiday_theme_grants g
  WHERE g.pool_player_id = v_player_id;

  SELECT
    CASE
      WHEN p.active_theme_key IS NOT NULL AND p.active_theme_key = ANY(v_grants)
      THEN p.active_theme_key
      ELSE NULL
    END,
    p.reduced_effects
  INTO v_active_theme, v_reduced_effects
  FROM public.player_holiday_theme_preferences p
  WHERE p.pool_player_id = v_player_id;

  RETURN jsonb_build_object(
    'playerId', v_player_id,
    'grantedThemes', to_jsonb(COALESCE(v_grants, ARRAY[]::text[])),
    'activeTheme', v_active_theme,
    'reducedEffects', COALESCE(v_reduced_effects, false)
  );
END;
$$;
REVOKE ALL ON FUNCTION pickle_private.get_my_holiday_theme_state() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION pickle_private.get_my_holiday_theme_state() TO authenticated;

CREATE FUNCTION public.get_my_holiday_theme_state()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$ SELECT pickle_private.get_my_holiday_theme_state() $$;
REVOKE ALL ON FUNCTION public.get_my_holiday_theme_state() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_holiday_theme_state() TO authenticated;

CREATE FUNCTION pickle_private.set_my_holiday_theme(
  p_theme_key text DEFAULT NULL,
  p_reduced_effects boolean DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_player_id uuid;
  v_theme text := NULLIF(btrim(p_theme_key), '');
BEGIN
  v_player_id := pickle_private.lock_player_account();
  IF v_player_id IS NULL THEN
    RAISE EXCEPTION 'HOLIDAY_THEME_LINK: A linked player account is required' USING ERRCODE = '42501';
  END IF;

  IF v_theme IS NOT NULL THEN
    IF v_theme !~ '^[a-z0-9_]{1,40}$' THEN
      RAISE EXCEPTION 'HOLIDAY_THEME_INVALID: Invalid theme key' USING ERRCODE = '22023';
    END IF;

    PERFORM 1
    FROM public.player_holiday_theme_grants g
    WHERE g.pool_player_id = v_player_id
      AND g.theme_key = v_theme
    FOR SHARE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'HOLIDAY_THEME_NOT_GRANTED: Theme access has not been granted' USING ERRCODE = '42501';
    END IF;
  END IF;

  INSERT INTO public.player_holiday_theme_preferences (
    pool_player_id,
    active_theme_key,
    reduced_effects,
    updated_at
  )
  VALUES (
    v_player_id,
    v_theme,
    COALESCE(p_reduced_effects, false),
    now()
  )
  ON CONFLICT (pool_player_id) DO UPDATE SET
    active_theme_key = EXCLUDED.active_theme_key,
    reduced_effects = COALESCE(p_reduced_effects, public.player_holiday_theme_preferences.reduced_effects),
    updated_at = now();

  RETURN pickle_private.get_my_holiday_theme_state();
END;
$$;
REVOKE ALL ON FUNCTION pickle_private.set_my_holiday_theme(text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION pickle_private.set_my_holiday_theme(text, boolean) TO authenticated;

CREATE FUNCTION public.set_my_holiday_theme(
  p_theme_key text DEFAULT NULL,
  p_reduced_effects boolean DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$ SELECT pickle_private.set_my_holiday_theme(p_theme_key, p_reduced_effects) $$;
REVOKE ALL ON FUNCTION public.set_my_holiday_theme(text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_my_holiday_theme(text, boolean) TO authenticated;

CREATE FUNCTION pickle_private.list_player_holiday_theme_grants()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM pickle_private.require_admin();

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'playerId', p.id,
          'name', p.name,
          'status', p.status,
          'avatarUrl', p.avatar_url,
          'hasAccount', (pa.user_id IS NOT NULL),
          'leagueIds', COALESCE(leagues.league_ids, '[]'::jsonb),
          'grantedThemes', COALESCE(grants.theme_keys, '[]'::jsonb),
          'activeTheme', CASE
            WHEN pref.active_theme_key IS NOT NULL
              AND grants.theme_key_arr IS NOT NULL
              AND pref.active_theme_key = ANY(grants.theme_key_arr)
            THEN pref.active_theme_key
            ELSE NULL
          END
        )
        ORDER BY lower(p.name), p.id
      )
      FROM public.player_pool p
      LEFT JOIN public.player_accounts pa ON pa.pool_player_id = p.id
      LEFT JOIN public.player_holiday_theme_preferences pref ON pref.pool_player_id = p.id
      LEFT JOIN LATERAL (
        SELECT jsonb_agg(lp.league_id ORDER BY lp.league_id) AS league_ids
        FROM public.league_players lp
        WHERE lp.pool_player_id = p.id
      ) leagues ON true
      LEFT JOIN LATERAL (
        SELECT
          jsonb_agg(g.theme_key ORDER BY g.granted_at ASC, g.theme_key ASC) AS theme_keys,
          array_agg(g.theme_key ORDER BY g.granted_at ASC, g.theme_key ASC) AS theme_key_arr
        FROM public.player_holiday_theme_grants g
        WHERE g.pool_player_id = p.id
      ) grants ON true
      WHERE p.status <> 'archived'
    ),
    '[]'::jsonb
  );
END;
$$;
REVOKE ALL ON FUNCTION pickle_private.list_player_holiday_theme_grants() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION pickle_private.list_player_holiday_theme_grants() TO authenticated;

CREATE FUNCTION public.list_player_holiday_theme_grants()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$ SELECT pickle_private.list_player_holiday_theme_grants() $$;
REVOKE ALL ON FUNCTION public.list_player_holiday_theme_grants() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_player_holiday_theme_grants() TO authenticated;

CREATE FUNCTION pickle_private.grant_player_holiday_theme(
  p_theme_key text,
  p_player_ids uuid[]
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_theme text := btrim(COALESCE(p_theme_key, ''));
  v_inserted integer := 0;
BEGIN
  PERFORM pickle_private.require_admin();

  IF v_theme !~ '^[a-z0-9_]{1,40}$' THEN
    RAISE EXCEPTION 'HOLIDAY_THEME_INVALID: Invalid theme key' USING ERRCODE = '22023';
  END IF;

  IF p_player_ids IS NULL OR cardinality(p_player_ids) = 0 THEN
    RETURN 0;
  END IF;

  WITH inserted AS (
    INSERT INTO public.player_holiday_theme_grants (pool_player_id, theme_key, granted_by)
    SELECT p.id, v_theme, (SELECT auth.uid())
    FROM public.player_pool p
    WHERE p.id = ANY(p_player_ids)
      AND p.status <> 'archived'
    ON CONFLICT (pool_player_id, theme_key) DO NOTHING
    RETURNING pool_player_id
  )
  SELECT count(*)::integer INTO v_inserted FROM inserted;

  RETURN v_inserted;
END;
$$;
REVOKE ALL ON FUNCTION pickle_private.grant_player_holiday_theme(text, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION pickle_private.grant_player_holiday_theme(text, uuid[]) TO authenticated;

CREATE FUNCTION public.grant_player_holiday_theme(
  p_theme_key text,
  p_player_ids uuid[]
)
RETURNS integer
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$ SELECT pickle_private.grant_player_holiday_theme(p_theme_key, p_player_ids) $$;
REVOKE ALL ON FUNCTION public.grant_player_holiday_theme(text, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_player_holiday_theme(text, uuid[]) TO authenticated;

CREATE FUNCTION pickle_private.revoke_player_holiday_theme(
  p_theme_key text,
  p_player_ids uuid[] DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_theme text := btrim(COALESCE(p_theme_key, ''));
  v_revoked integer := 0;
BEGIN
  PERFORM pickle_private.require_admin();

  IF v_theme !~ '^[a-z0-9_]{1,40}$' THEN
    RAISE EXCEPTION 'HOLIDAY_THEME_INVALID: Invalid theme key' USING ERRCODE = '22023';
  END IF;

  IF p_player_ids IS NOT NULL AND cardinality(p_player_ids) = 0 THEN
    RETURN 0;
  END IF;

  WITH removed AS (
    DELETE FROM public.player_holiday_theme_grants g
    WHERE g.theme_key = v_theme
      AND (p_player_ids IS NULL OR g.pool_player_id = ANY(p_player_ids))
    RETURNING g.pool_player_id
  ),
  cleared AS (
    UPDATE public.player_holiday_theme_preferences pref
    SET active_theme_key = NULL,
        updated_at = now()
    WHERE pref.pool_player_id IN (SELECT pool_player_id FROM removed)
      AND pref.active_theme_key = v_theme
  )
  SELECT count(*)::integer INTO v_revoked FROM removed;

  RETURN v_revoked;
END;
$$;
REVOKE ALL ON FUNCTION pickle_private.revoke_player_holiday_theme(text, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION pickle_private.revoke_player_holiday_theme(text, uuid[]) TO authenticated;

CREATE FUNCTION public.revoke_player_holiday_theme(
  p_theme_key text,
  p_player_ids uuid[] DEFAULT NULL
)
RETURNS integer
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$ SELECT pickle_private.revoke_player_holiday_theme(p_theme_key, p_player_ids) $$;
REVOKE ALL ON FUNCTION public.revoke_player_holiday_theme(text, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_player_holiday_theme(text, uuid[]) TO authenticated;
