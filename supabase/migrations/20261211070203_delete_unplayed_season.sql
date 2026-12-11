-- Keep immutable reset receipts after the season they describe is removed.
ALTER TABLE pickle_private.season_match_deletions
  DROP CONSTRAINT season_match_deletions_season_id_fkey,
  ADD COLUMN season_snapshot jsonb;

-- Require the reviewed RPC even for administrators using the Data API.
REVOKE DELETE, TRUNCATE ON public.seasons FROM PUBLIC, anon, authenticated;

CREATE FUNCTION pickle_private.season_deletion_preview(p_season_id uuid, p_entire_season boolean)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  s public.seasons;
  league_status text;
  fixture_rows jsonb;
  bet_rows jsonb;
  deletable boolean;
  snapshot jsonb;
  preview jsonb;
BEGIN
  PERFORM pickle_private.require_admin();
  SELECT * INTO s FROM public.seasons WHERE id = p_season_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'SEASON_DELETE_BLOCKED: Season not found'; END IF;

  SELECT status INTO league_status FROM public.leagues WHERE id = s.league_id;
  SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY m.id), '[]'::jsonb) INTO fixture_rows
    FROM public.matches m WHERE m.season_id = p_season_id;
  SELECT coalesce(jsonb_agg(to_jsonb(b) ORDER BY b.id), '[]'::jsonb) INTO bet_rows
    FROM public.pickle_bets b WHERE b.season_id = p_season_id;

  deletable := s.status = 'active' AND league_status = 'active'
    AND (p_entire_season OR jsonb_array_length(fixture_rows) > 0)
    AND NOT EXISTS (SELECT 1 FROM public.pickle_awards WHERE season_id = p_season_id)
    AND NOT EXISTS (SELECT 1 FROM public.matches WHERE season_id = p_season_id AND
      (status IS DISTINCT FROM 'scheduled' OR home_score IS NOT NULL OR away_score IS NOT NULL
        OR winner_team_id IS NOT NULL OR result_recorded_at IS NOT NULL OR live_status = 'playing'))
    AND NOT EXISTS (SELECT 1 FROM public.rating_history h JOIN public.matches m ON m.id = h.match_id WHERE m.season_id = p_season_id)
    AND NOT EXISTS (SELECT 1 FROM public.pickle_bet_settlements r JOIN public.matches m ON m.id = r.match_id WHERE m.season_id = p_season_id)
    AND NOT EXISTS (SELECT 1 FROM public.pickle_transactions WHERE season_id = p_season_id AND (p_entire_season OR kind IN ('bet', 'reversal')))
    AND NOT EXISTS (SELECT 1 FROM public.pickle_bets WHERE season_id = p_season_id AND state IN ('review', 'settled', 'refunded'));

  -- Preserve fingerprints issued by the existing fixture reset preview.
  snapshot := jsonb_build_array(s.status, league_status, fixture_rows, bet_rows);
  preview := jsonb_build_object('seasonId', s.id, 'matchCount', jsonb_array_length(fixture_rows), 'betCount', jsonb_array_length(bet_rows),
    'openCount', (SELECT count(*) FROM public.pickle_bets WHERE season_id = s.id AND state = 'open'),
    'acceptedCount', (SELECT count(*) FROM public.pickle_bets WHERE season_id = s.id AND state = 'accepted'),
    'releasedPoints', (SELECT coalesce(sum(creator_stake + CASE WHEN acceptor_id IS NOT NULL THEN acceptor_stake ELSE 0 END), 0)::text
      FROM public.pickle_bets WHERE season_id = s.id AND state IN ('open', 'accepted', 'review')));

  IF p_entire_season THEN
    deletable := deletable AND NOT EXISTS (SELECT 1 FROM public.rotation_events e WHERE e.season_id = s.id AND
      (e.status <> 'draft' OR EXISTS (SELECT 1 FROM public.rotation_matches m WHERE m.event_id = e.id AND m.status <> 'available')));
    snapshot := jsonb_build_array(snapshot, s,
      (SELECT jsonb_agg(t ORDER BY t.id) FROM public.teams t WHERE t.season_id = s.id),
      (SELECT jsonb_agg(p ORDER BY p.id) FROM public.players p WHERE p.season_id = s.id),
      (SELECT jsonb_agg(r ORDER BY r.pool_player_id) FROM public.season_roster r WHERE r.season_id = s.id),
      (SELECT to_jsonb(p) FROM public.pickle_season_settings p WHERE p.season_id = s.id),
      (SELECT jsonb_agg(e ORDER BY e.id) FROM public.rotation_events e WHERE e.season_id = s.id),
      (SELECT jsonb_agg(p ORDER BY p.id) FROM public.rotation_players p JOIN public.rotation_events e ON e.id = p.event_id WHERE e.season_id = s.id),
      (SELECT jsonb_agg(m ORDER BY m.id) FROM public.rotation_matches m JOIN public.rotation_events e ON e.id = m.event_id WHERE e.season_id = s.id));
    preview := preview || jsonb_build_object('seasonName', s.name);
  END IF;
  RETURN preview || jsonb_build_object('canDelete', deletable, 'fingerprint', md5(snapshot::text));
END $$;

CREATE FUNCTION pickle_private.delete_unplayed_season_data(
  p_season_id uuid, p_fingerprint text, p_request_id uuid, p_entire_season boolean
) RETURNS jsonb LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  league uuid;
  s public.seasons;
  preview jsonb;
  previous pickle_private.season_match_deletions;
  result jsonb;
  deleted integer;
BEGIN
  PERFORM pickle_private.require_admin();
  IF p_request_id IS NULL OR p_fingerprint IS NULL OR p_fingerprint = '' THEN
    RAISE EXCEPTION 'SEASON_DELETE_STALE: Review the deletion first' USING ERRCODE = '40001';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('season_match_deletion:' || p_request_id::text, 0));
  SELECT * INTO previous FROM pickle_private.season_match_deletions WHERE request_id = p_request_id;
  IF FOUND THEN
    IF previous.season_id IS DISTINCT FROM p_season_id OR previous.fingerprint <> p_fingerprint
      OR previous.removed_by <> auth.uid() OR (previous.season_snapshot IS NOT NULL) <> p_entire_season THEN
      RAISE EXCEPTION 'SEASON_DELETE_REQUEST: Request identifier reused with different terms';
    END IF;
    RETURN previous.result;
  END IF;

  SELECT league_id INTO league FROM public.seasons WHERE id = p_season_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'SEASON_DELETE_BLOCKED: Season not found'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('league_replace_ratings:' || league::text, 0));
  -- Refuse a busy schedule instead of waiting on operations with a different lock order.
  IF NOT pg_try_advisory_xact_lock(hashtextextended('sdsap_live_queue:' || p_season_id::text, 0)) THEN
    RAISE EXCEPTION 'SEASON_DELETE_STALE: Match operations are in progress. Review again' USING ERRCODE = '40001';
  END IF;
  SELECT * INTO s FROM public.seasons WHERE id = p_season_id FOR UPDATE NOWAIT;
  IF NOT FOUND OR s.league_id <> league THEN
    RAISE EXCEPTION 'SEASON_DELETE_STALE: Season changed. Review again' USING ERRCODE = '40001';
  END IF;
  PERFORM 1 FROM public.matches WHERE season_id = s.id ORDER BY id FOR UPDATE NOWAIT;
  PERFORM 1 FROM public.pickle_bets WHERE season_id = s.id ORDER BY id FOR UPDATE NOWAIT;

  IF p_entire_season THEN
    IF NOT pg_try_advisory_xact_lock(hashtextextended('rotation-season:' || s.id::text, 0)) THEN
      RAISE EXCEPTION 'SEASON_DELETE_STALE: Rotation schedule operations are in progress. Review again' USING ERRCODE = '40001';
    END IF;
    PERFORM 1 FROM public.leagues WHERE id = league FOR SHARE NOWAIT;
    PERFORM 1 FROM public.teams WHERE season_id = s.id ORDER BY id FOR UPDATE NOWAIT;
    PERFORM 1 FROM public.players WHERE season_id = s.id ORDER BY id FOR UPDATE NOWAIT;
    PERFORM 1 FROM public.season_roster WHERE season_id = s.id ORDER BY pool_player_id FOR UPDATE NOWAIT;
    PERFORM 1 FROM public.pickle_season_settings WHERE season_id = s.id FOR UPDATE NOWAIT;
    PERFORM 1 FROM public.rotation_events WHERE season_id = s.id ORDER BY id FOR UPDATE NOWAIT;
    PERFORM 1 FROM public.rotation_players p JOIN public.rotation_events e ON e.id = p.event_id
      WHERE e.season_id = s.id ORDER BY p.id FOR UPDATE OF p NOWAIT;
    PERFORM 1 FROM public.rotation_matches m JOIN public.rotation_events e ON e.id = m.event_id
      WHERE e.season_id = s.id ORDER BY m.id FOR UPDATE OF m NOWAIT;
  END IF;

  preview := pickle_private.season_deletion_preview(s.id, p_entire_season);
  IF NOT (preview->>'canDelete')::boolean THEN
    RAISE EXCEPTION 'SEASON_DELETE_BLOCKED: Only active, unplayed seasons without protected history can be deleted';
  END IF;
  IF preview->>'fingerprint' <> p_fingerprint THEN
    RAISE EXCEPTION 'SEASON_DELETE_STALE: Season data changed. Review the deletion again' USING ERRCODE = '40001';
  END IF;

  result := preview - 'fingerprint' - 'canDelete';
  INSERT INTO pickle_private.season_match_deletions(request_id, season_id, removed_by, fingerprint, matches, bets, result, season_snapshot)
  SELECT p_request_id, s.id, auth.uid(), p_fingerprint,
    (SELECT coalesce(jsonb_agg(m ORDER BY m.id), '[]'::jsonb) FROM public.matches m WHERE m.season_id = s.id),
    (SELECT coalesce(jsonb_agg(b ORDER BY b.id), '[]'::jsonb) FROM public.pickle_bets b WHERE b.season_id = s.id),
    result, CASE WHEN p_entire_season THEN to_jsonb(s) END;

  -- Held stakes are derived from the contracts. No wallet transactions are written.
  DELETE FROM public.pickle_bets WHERE season_id = s.id;
  GET DIAGNOSTICS deleted = ROW_COUNT;
  IF deleted <> (preview->>'betCount')::integer THEN RAISE EXCEPTION 'SEASON_DELETE_STALE: Bet list changed'; END IF;
  DELETE FROM public.matches WHERE season_id = s.id;
  GET DIAGNOSTICS deleted = ROW_COUNT;
  IF deleted <> (preview->>'matchCount')::integer THEN RAISE EXCEPTION 'SEASON_DELETE_STALE: Match list changed'; END IF;

  IF p_entire_season THEN
    -- Season foreign keys cascade to teams, roster, prize settings and draft rotation data.
    DELETE FROM public.seasons WHERE id = s.id;
    IF NOT FOUND THEN RAISE EXCEPTION 'SEASON_DELETE_STALE: Season could not be deleted'; END IF;
  ELSIF s.format = 'team_duel' THEN
    UPDATE public.seasons SET duel_draft_rating_revision = NULL, duel_draft_rating_fingerprint = NULL WHERE id = s.id;
    PERFORM public.validate_league_duel_season(s.id);
  END IF;
  RETURN result;
EXCEPTION WHEN lock_not_available THEN
  RAISE EXCEPTION 'SEASON_DELETE_STALE: Season operations are in progress. Review again' USING ERRCODE = '40001';
END $$;

CREATE OR REPLACE FUNCTION public.season_match_deletion_preview(p_season_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT pickle_private.season_deletion_preview(p_season_id, false);
$$;

CREATE OR REPLACE FUNCTION public.delete_unplayed_season_matches_and_bets(p_season_id uuid, p_fingerprint text, p_request_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT pickle_private.delete_unplayed_season_data(p_season_id, p_fingerprint, p_request_id, false);
$$;

CREATE FUNCTION public.season_deletion_preview(p_season_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT pickle_private.season_deletion_preview(p_season_id, true);
$$;

CREATE FUNCTION public.delete_unplayed_season(p_season_id uuid, p_fingerprint text, p_request_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT pickle_private.delete_unplayed_season_data(p_season_id, p_fingerprint, p_request_id, true);
$$;

REVOKE ALL ON FUNCTION pickle_private.season_deletion_preview(uuid, boolean),
  pickle_private.delete_unplayed_season_data(uuid, text, uuid, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.season_deletion_preview(uuid),
  public.delete_unplayed_season(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.season_deletion_preview(uuid),
  public.delete_unplayed_season(uuid, text, uuid) TO authenticated;
