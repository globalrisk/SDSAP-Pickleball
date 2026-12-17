-- Restore admin match cancellation for unplayed scheduled fixtures across
-- Round Robin, League Team Duel (1- and 2-game fixtures), and Balanced Mixer.
-- Cancelled fixtures never affect ratings, rating history, or standings, and
-- pickle_private.guard_match automatically voids open/accepted/review bets.

CREATE OR REPLACE FUNCTION public.guard_match_cancellation() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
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

CREATE OR REPLACE FUNCTION pickle_private.cancel_unplayed_match(p_match_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  m public.matches;
BEGIN
  PERFORM pickle_private.require_admin();
  m := pickle_private.lock_match(p_match_id);
  IF m.status = 'cancelled' THEN
    RETURN;
  END IF;
  IF m.status <> 'scheduled' THEN
    RAISE EXCEPTION 'MATCH_CANCEL: Only an unplayed match can be cancelled';
  END IF;
  UPDATE public.matches
  SET
    status = 'cancelled',
    winner_team_id = NULL,
    home_score = NULL,
    away_score = NULL,
    result_recorded_at = NULL,
    live_status = 'available',
    live_court_number = NULL
  WHERE id = m.id;
  -- Deliberately leave league ratings, rating history, rating revision and wallets untouched.
END $$;

REVOKE ALL ON FUNCTION pickle_private.cancel_unplayed_match(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION pickle_private.cancel_unplayed_match(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.cancel_unplayed_match(p_match_id uuid) RETURNS void
LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT pickle_private.cancel_unplayed_match(p_match_id)
$$;

REVOKE ALL ON FUNCTION public.cancel_unplayed_match(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_unplayed_match(uuid) TO authenticated;

-- Allow cancelling game 2 directly and allow game 2 to proceed if game 1 was cancelled.
CREATE OR REPLACE FUNCTION public.guard_team_duel_fixture_game_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  target public.seasons;
  games_per_fixture integer;
  league_games_per_fixture integer;
BEGIN
  IF NEW.duel_sequence_number IS NULL THEN
    IF NEW.duel_game_in_fixture <> 1 THEN
      RAISE EXCEPTION 'Only Team Duel fixtures can use game 2' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  SELECT * INTO target FROM public.seasons WHERE id = NEW.season_id;
  IF TG_OP = 'INSERT' THEN
    IF target.duel_draft_plan IS NOT NULL
       AND NOT (target.duel_draft_plan->'settings' ? 'gamesPerFixture') THEN
      SELECT team_duel_games_per_fixture INTO league_games_per_fixture
      FROM public.leagues WHERE id = target.league_id;
      IF league_games_per_fixture = 2 THEN
        RAISE EXCEPTION 'DUEL_STALE_DRAFT: Generate a new Team Duel plan for two games per fixture' USING ERRCODE = '40001';
      END IF;
    END IF;
  END IF;

  games_per_fixture := coalesce((target.duel_draft_plan->'settings'->>'gamesPerFixture')::integer, 1);
  IF NEW.duel_game_in_fixture <> (NEW.duel_sequence_number - 1) % games_per_fixture + 1 THEN
    RAISE EXCEPTION 'Invalid Team Duel fixture game number' USING ERRCODE = '23514';
  END IF;
  IF games_per_fixture = 1 THEN
    RETURN NEW;
  END IF;

  IF NEW.duel_game_in_fixture = 2 THEN
    IF (NEW.status NOT IN ('scheduled', 'cancelled') OR NEW.live_status <> 'available') AND NOT EXISTS (
      SELECT 1 FROM public.matches first_game
      WHERE first_game.season_id = NEW.season_id
        AND first_game.duel_sequence_number = NEW.duel_sequence_number - 1
        AND first_game.status IN ('completed', 'forfeit', 'cancelled')
    ) THEN
      RAISE EXCEPTION 'DUEL_GAME_ORDER: Record game 1 before playing or recording game 2' USING ERRCODE = '23514';
    END IF;
  ELSIF TG_OP = 'UPDATE' AND OLD.status <> 'scheduled' AND NEW.status = 'scheduled' AND EXISTS (
    SELECT 1 FROM public.matches second_game
    WHERE second_game.season_id = NEW.season_id
      AND second_game.duel_sequence_number = NEW.duel_sequence_number + 1
      AND (second_game.status <> 'scheduled' OR second_game.live_status <> 'available')
  ) THEN
    RAISE EXCEPTION 'DUEL_GAME_ORDER: Game 2 already depends on the result of game 1' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

NOTIFY pgrst, 'reload schema';
