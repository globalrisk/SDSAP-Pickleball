-- Global identity lifecycle. League inactivity alone does not archive a profile.
ALTER TABLE public.player_pool DROP CONSTRAINT player_pool_status_check,
  ADD CONSTRAINT player_pool_status_check CHECK (status IN ('active','inactive','archived'));
REVOKE DELETE, TRUNCATE ON public.player_pool FROM PUBLIC, anon, authenticated;
CREATE POLICY directory_archive_guard ON public.player_pool AS RESTRICTIVE FOR UPDATE
  TO authenticated USING (status <> 'archived') WITH CHECK (status <> 'archived');

CREATE FUNCTION pickle_private.check_directory_membership() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.status = 'active' THEN
    PERFORM 1 FROM public.player_pool WHERE id = NEW.pool_player_id AND status <> 'archived' FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'PLAYER_ARCHIVED'; END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION pickle_private.check_directory_membership() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER check_directory_membership BEFORE INSERT OR UPDATE OF status, pool_player_id
  ON public.league_players FOR EACH ROW EXECUTE FUNCTION pickle_private.check_directory_membership();

CREATE FUNCTION public.manage_directory_player(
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
    -- Existing destination memberships, badges and ratings take precedence.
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
