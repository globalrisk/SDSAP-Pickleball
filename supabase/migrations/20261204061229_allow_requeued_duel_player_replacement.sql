-- Returning a match to the queue allows substitutions while betting stays closed.
CREATE OR REPLACE FUNCTION pickle_private.replace_league_duel_match_player(
  p_match_id uuid, p_outgoing_player_id uuid, p_incoming_player_id uuid,
  p_expected_home uuid[], p_expected_away uuid[]
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  target public.matches;
  target_season_id uuid;
  target_league_id uuid;
  outgoing_team_id uuid;
  planned_home uuid[];
  planned_away uuid[];
  actual_home uuid[];
  actual_away uuid[];
  actual_participants uuid[];
  next_status text;
BEGIN
  IF NOT pickle_private.is_admin() THEN
    RAISE EXCEPTION 'DUEL_SUB_ADMIN: Administrator access is required' USING ERRCODE = '42501';
  END IF;
  SELECT m.season_id, s.league_id INTO target_season_id, target_league_id
  FROM public.matches m JOIN public.seasons s ON s.id = m.season_id WHERE m.id = p_match_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'DUEL_SUB_STALE: Match was not found' USING ERRCODE = '40001';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('league_replace_ratings:' || target_league_id::text, 0));
  -- Live and direct writes may already hold the queue or a row lock.
  IF NOT pg_try_advisory_xact_lock(hashtextextended('sdsap_live_queue:' || target_season_id::text, 0)) THEN
    RAISE lock_not_available;
  END IF;
  PERFORM 1 FROM public.seasons s JOIN public.leagues l ON l.id = s.league_id
  WHERE s.id = target_season_id AND s.league_id = target_league_id
    AND s.format = 'team_duel' AND s.status = 'active' AND l.status = 'active'
  FOR UPDATE OF s NOWAIT FOR SHARE OF l NOWAIT;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'DUEL_SUB_LOCKED: An active Team Duel season is required' USING ERRCODE = '23514';
  END IF;
  SELECT * INTO target FROM public.matches
    WHERE id = p_match_id AND season_id = target_season_id FOR UPDATE NOWAIT;
  IF NOT FOUND OR target.duel_sequence_number IS NULL
    OR target.status <> 'scheduled' OR target.live_status = 'playing'
    OR target.result_recorded_at IS NOT NULL
    OR EXISTS (SELECT 1 FROM public.rating_history WHERE match_id = p_match_id) THEN
    RAISE EXCEPTION 'DUEL_SUB_LOCKED: The match lineup is locked' USING ERRCODE = '23514';
  END IF;
  IF target.home_pool_player_ids IS DISTINCT FROM p_expected_home
    OR target.away_pool_player_ids IS DISTINCT FROM p_expected_away THEN
    RAISE EXCEPTION 'DUEL_SUB_STALE: Match lineup changed' USING ERRCODE = '40001';
  END IF;

  actual_home := target.home_pool_player_ids;
  actual_away := target.away_pool_player_ids;
  planned_home := coalesce(target.duel_planned_home_pool_player_ids, actual_home);
  planned_away := coalesce(target.duel_planned_away_pool_player_ids, actual_away);
  IF p_outgoing_player_id = ANY(actual_home) THEN
    outgoing_team_id := target.home_team_id;
    actual_home := array_replace(actual_home, p_outgoing_player_id, p_incoming_player_id);
  ELSIF p_outgoing_player_id = ANY(actual_away) THEN
    outgoing_team_id := target.away_team_id;
    actual_away := array_replace(actual_away, p_outgoing_player_id, p_incoming_player_id);
  ELSE
    RAISE EXCEPTION 'DUEL_SUB_STALE: The outgoing player is no longer in this match' USING ERRCODE = '40001';
  END IF;
  IF p_incoming_player_id = ANY(target.home_pool_player_ids || target.away_pool_player_ids) OR NOT EXISTS (
    SELECT 1 FROM public.players p JOIN public.league_players member
      ON member.league_id = target_league_id AND member.pool_player_id = p.pool_player_id
    WHERE p.season_id = target_season_id AND p.team_id = outgoing_team_id
      AND p.pool_player_id = p_incoming_player_id AND member.status = 'active'
  ) OR EXISTS (
    SELECT 1 FROM public.matches m
    WHERE m.season_id = target_season_id AND m.status = 'scheduled' AND m.live_status = 'playing'
      AND p_incoming_player_id = ANY(public.league_match_participant_ids(m))
  ) THEN
    RAISE EXCEPTION 'DUEL_SUB_INELIGIBLE: Choose an active teammate free to join this match' USING ERRCODE = '23514';
  END IF;

  next_status := target.live_status;
  actual_participants := actual_home || actual_away;
  IF next_status = 'up_next' AND (
    (SELECT count(*) FROM public.players WHERE season_id = target_season_id AND is_present
      AND pool_player_id = ANY(actual_participants)) <> 4
    OR EXISTS (
      SELECT 1 FROM public.matches m
      WHERE m.season_id = target_season_id AND m.status = 'scheduled' AND m.live_status = 'playing'
        AND actual_participants && public.league_match_participant_ids(m)
    )
  ) THEN
    next_status := 'available';
  END IF;

  INSERT INTO pickle_private.duel_substitution_context VALUES (txid_current(), p_match_id);
  UPDATE public.matches
  SET home_pool_player_ids = actual_home, away_pool_player_ids = actual_away,
      duel_planned_home_pool_player_ids = nullif(planned_home, actual_home),
      duel_planned_away_pool_player_ids = nullif(planned_away, actual_away),
      live_status = next_status
  WHERE id = p_match_id;
  DELETE FROM pickle_private.duel_substitution_context
  WHERE transaction_id = txid_current() AND match_id = p_match_id;
EXCEPTION WHEN lock_not_available THEN
  RAISE EXCEPTION 'DUEL_SUB_BUSY: Match operations are in progress. Review and try again'
    USING ERRCODE = '40001';
END;
$$;
