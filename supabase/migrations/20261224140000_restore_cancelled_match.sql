CREATE OR REPLACE FUNCTION public.guard_match_cancellation() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  -- Only the explicit restore RPC may reschedule a cancelled fixture.
  IF TG_OP = 'UPDATE' AND OLD.status = 'cancelled' AND NEW.status = 'scheduled'
    AND current_setting('app.restore_match_id', true) = OLD.id::text
    AND (NEW.winner_team_id, NEW.home_score, NEW.away_score, NEW.result_recorded_at) IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.status = 'cancelled' AND
    (NEW.status, NEW.winner_team_id, NEW.home_score, NEW.away_score, NEW.result_recorded_at)
      IS DISTINCT FROM (OLD.status, OLD.winner_team_id, OLD.home_score, OLD.away_score, OLD.result_recorded_at) THEN
    RAISE EXCEPTION 'MATCH_CANCELLED: A cancelled match cannot receive a result';
  END IF;

  IF NEW.status = 'cancelled' THEN
    IF TG_OP = 'INSERT' THEN
      RAISE EXCEPTION 'MATCH_CANCEL: Only an existing unplayed match can be cancelled';
    END IF;
    IF OLD.status NOT IN ('scheduled', 'cancelled')
      OR OLD.winner_team_id IS NOT NULL
      OR OLD.home_score IS NOT NULL
      OR OLD.away_score IS NOT NULL
      OR OLD.result_recorded_at IS NOT NULL
      OR EXISTS (SELECT 1 FROM public.rating_history WHERE match_id = OLD.id) THEN
      RAISE EXCEPTION 'MATCH_CANCEL: Only an unplayed match can be cancelled';
    END IF;
    IF NOT EXISTS (
      SELECT 1
      FROM public.seasons s
      JOIN public.leagues l ON l.id = s.league_id
      WHERE s.id = NEW.season_id AND s.status = 'active' AND l.status = 'active'
    ) THEN
      RAISE EXCEPTION 'MATCH_CANCEL: League and season must be active';
    END IF;
    NEW.live_status := 'available';
    NEW.live_court_number := NULL;
  END IF;

  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION pickle_private.restore_cancelled_match(p_match_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  m public.matches;
BEGIN
  PERFORM pickle_private.require_admin();
  m := pickle_private.lock_match(p_match_id);
  IF NOT EXISTS (
    SELECT 1 FROM public.seasons s JOIN public.leagues l ON l.id = s.league_id
    WHERE s.id = m.season_id AND s.status = 'active' AND l.status = 'active'
    FOR SHARE OF s, l
  ) THEN
    RAISE EXCEPTION 'MATCH_RESTORE: League and season must be active';
  END IF;
  IF m.status <> 'cancelled'
    OR NOT ((m.winner_team_id, m.home_score, m.away_score, m.result_recorded_at) IS NULL)
    OR EXISTS (SELECT 1 FROM public.rating_history WHERE match_id = m.id) THEN
    RAISE EXCEPTION 'MATCH_RESTORE: Only cancelled unplayed matches can be restored';
  END IF;

  PERFORM set_config('app.restore_match_id', m.id::text, true);
  UPDATE public.matches SET status = 'scheduled', live_status = 'available', live_court_number = NULL
  WHERE id = m.id;
  PERFORM set_config('app.restore_match_id', '', true);
END $$;

REVOKE ALL ON FUNCTION pickle_private.restore_cancelled_match(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION pickle_private.restore_cancelled_match(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.restore_cancelled_match(p_match_id uuid) RETURNS void
LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT pickle_private.restore_cancelled_match(p_match_id)
$$;

REVOKE ALL ON FUNCTION public.restore_cancelled_match(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_cancelled_match(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
