-- The save and replacement RPCs already serialize writes by league.
-- Check only new or changed lineups so existing repeats remain playable.
CREATE FUNCTION pickle_private.guard_unique_mixer_matchup()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (OLD.home_pool_player_ids, OLD.away_pool_player_ids)
    IS NOT DISTINCT FROM (NEW.home_pool_player_ids, NEW.away_pool_player_ids) THEN
    RETURN NEW;
  END IF;
  -- Each side contains two distinct players. Array containment ignores order.
  IF EXISTS (
    SELECT 1 FROM public.matches m
    WHERE m.season_id = NEW.season_id AND m.id <> NEW.id
      AND m.mixer_sequence_number IS NOT NULL
      AND ((m.home_pool_player_ids @> NEW.home_pool_player_ids AND m.away_pool_player_ids @> NEW.away_pool_player_ids)
        OR (m.home_pool_player_ids @> NEW.away_pool_player_ids AND m.away_pool_player_ids @> NEW.home_pool_player_ids))
  ) THEN
    RAISE EXCEPTION 'MIXER_DUPLICATE: These two pairs already have a match' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION pickle_private.guard_unique_mixer_matchup() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER mixer_unique_matchup
AFTER INSERT OR UPDATE OF home_pool_player_ids, away_pool_player_ids ON public.matches
FOR EACH ROW WHEN (NEW.mixer_sequence_number IS NOT NULL)
EXECUTE FUNCTION pickle_private.guard_unique_mixer_matchup();
