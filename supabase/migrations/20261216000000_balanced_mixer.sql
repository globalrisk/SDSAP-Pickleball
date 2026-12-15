-- Free Style uses one immutable reviewed plan per season. The sequence number
-- is the one-based position in games. Only the match arrays reflect substitutions.
ALTER TABLE public.seasons
  DROP CONSTRAINT seasons_format_check,
  ADD CONSTRAINT seasons_format_check CHECK (format IN ('round_robin','team_duel','mixer')),
  ADD COLUMN mixer_plan jsonb,
  ADD COLUMN mixer_plan_hash text GENERATED ALWAYS AS (md5(mixer_plan::text)) STORED,
  ADD COLUMN mixer_lineup_revision integer NOT NULL DEFAULT 0,
  ADD CONSTRAINT mixer_plan_format CHECK (format = 'mixer' OR (mixer_plan IS NULL AND mixer_lineup_revision = 0));

ALTER TABLE public.matches ADD COLUMN mixer_sequence_number integer
  CHECK (mixer_sequence_number IS NULL OR (mixer_sequence_number > 0 AND duel_sequence_number IS NULL));
DROP INDEX public.matches_one_fixture_per_pair_per_season;
CREATE UNIQUE INDEX matches_one_fixture_per_pair_per_season ON public.matches
  (season_id, LEAST(home_team_id, away_team_id), GREATEST(home_team_id, away_team_id))
  WHERE duel_sequence_number IS NULL AND mixer_sequence_number IS NULL;
CREATE UNIQUE INDEX matches_unique_mixer_sequence ON public.matches(season_id, mixer_sequence_number)
  WHERE mixer_sequence_number IS NOT NULL;

CREATE OR REPLACE FUNCTION public.set_season_format_atomic(p_season_id uuid, p_format text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF (SELECT auth.jwt()->'app_metadata'->>'role') IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Administrator access is required'; END IF;
  IF p_format NOT IN ('round_robin', 'team_duel', 'mixer') OR p_format IS NULL THEN RAISE EXCEPTION 'Invalid season format'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('league_season_setup:' || p_season_id::text, 0));
  PERFORM 1 FROM public.seasons WHERE id = p_season_id AND status = 'active' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Only an active season can change format'; END IF;
  IF EXISTS (SELECT 1 FROM public.matches WHERE season_id = p_season_id) THEN RAISE EXCEPTION 'Season format is locked after schedule generation'; END IF;
  UPDATE public.seasons SET format = p_format WHERE id = p_season_id;
END;
$$;

-- Presence is season-scoped in players. Its team FK uses the first internal
-- side as the storage location. Actual pairs always come from the match.
CREATE OR REPLACE FUNCTION public.check_team_has_two_players()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE target uuid; old_target uuid; season_id uuid; season_format text;
BEGIN
  IF TG_TABLE_NAME = 'teams' THEN
    PERFORM public.validate_league_duel_season(COALESCE(NEW.season_id, OLD.season_id));
    IF TG_OP = 'UPDATE' AND NEW.season_id IS DISTINCT FROM OLD.season_id THEN
      PERFORM public.validate_league_duel_season(OLD.season_id);
    END IF;
    target := COALESCE(NEW.id, OLD.id);
  ELSE target := COALESCE(NEW.team_id, OLD.team_id);
    IF TG_OP = 'UPDATE' THEN old_target := OLD.team_id; END IF;
  END IF;
  FOR target IN SELECT DISTINCT id FROM unnest(ARRAY[target, old_target]) AS id WHERE id IS NOT NULL LOOP
    SELECT team.season_id, season.format INTO season_id, season_format
      FROM public.teams AS team JOIN public.seasons AS season ON season.id = team.season_id WHERE team.id = target;
    IF NOT FOUND OR season_format = 'mixer' THEN CONTINUE; END IF;
    IF season_format = 'team_duel' THEN PERFORM public.validate_league_duel_season(season_id);
    ELSIF (SELECT count(*) FROM public.players WHERE team_id = target) <> 2
      OR EXISTS (SELECT 1 FROM public.players WHERE team_id = target AND (duel_rank IS NOT NULL OR duel_tier IS NOT NULL)) THEN
      RAISE EXCEPTION 'Round-robin teams must have exactly two players without duel ranks' USING ERRCODE = '23514';
    END IF;
  END LOOP;
  RETURN NULL;
END;
$$;

CREATE FUNCTION pickle_private.validate_mixer_plan(p_season_id uuid, p_plan jsonb)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  settings jsonb := p_plan->'settings';
  games jsonb := p_plan->'games';
  roster uuid[];
  n integer;
  game_count integer := (settings->>'matchCount')::integer;
  courts integer := (settings->>'courtCount')::integer;
  partner_limit integer := (settings->>'maxPartnerMeetings')::integer;
  opponent_limit integer := (settings->>'maxOpponentMeetings')::integer;
  probability_limit double precision := (settings->>'maxMatchProbability')::double precision;
  spread_limit double precision := (settings->>'maxRatingDifference')::double precision;
  game jsonb;
  game_seq integer := 0;
  home_ids uuid[];
  away_ids uuid[];
  round_no integer;
  previous_round integer := 0;
  occupied uuid[] := '{}';
  appearances uuid[] := '{}';
  delta double precision;
  variance double precision;
  spread double precision;
  probability double precision;
  league uuid;
BEGIN
  SELECT league_id INTO league FROM public.seasons WHERE id=p_season_id;
  SELECT array_agg(pool_player_id ORDER BY pool_player_id) INTO roster
    FROM public.season_roster WHERE season_id=p_season_id;
  n := cardinality(roster);
  IF n IS NULL OR n NOT BETWEEN 5 AND 16 OR roster IS DISTINCT FROM ARRAY(
    SELECT id::uuid FROM jsonb_array_elements_text(p_plan->'rosterIds') id ORDER BY id::uuid
  ) OR (SELECT count(*) FROM public.league_players WHERE league_id=league
    AND pool_player_id=ANY(roster) AND status='active'
    AND rating::text NOT IN ('NaN','Infinity','-Infinity')
    AND rating_deviation >= 0 AND rating_deviation::text NOT IN ('NaN','Infinity')) <> n THEN
    RAISE EXCEPTION 'MIXER_STALE: Review the current roster' USING ERRCODE='40001';
  END IF;

  IF jsonb_typeof(p_plan) IS DISTINCT FROM 'object'
    OR jsonb_typeof(p_plan->'version') IS DISTINCT FROM 'number'
    OR (p_plan->>'version')::integer IS DISTINCT FROM 1
    OR jsonb_typeof(settings) IS DISTINCT FROM 'object'
    OR settings - ARRAY['matchCount','courtCount','maxPartnerMeetings','maxOpponentMeetings',
       'maxMatchProbability','maxRatingDifference'] <> '{}'::jsonb
    OR EXISTS (SELECT 1 FROM jsonb_each(settings) WHERE jsonb_typeof(value) NOT IN ('number','null'))
    OR game_count IS NULL OR game_count NOT BETWEEN (n+3)/4 AND 3*n
    OR jsonb_array_length(games) IS DISTINCT FROM game_count
    OR courts IS NULL OR courts NOT BETWEEN 1 AND n/4
    OR partner_limit NOT BETWEEN 1 AND 12 OR opponent_limit NOT BETWEEN 1 AND 12
    OR probability_limit NOT BETWEEN 0.5 AND 1
    OR spread_limit < 0 OR spread_limit::text IN ('NaN','Infinity') THEN
    RAISE EXCEPTION 'MIXER_INVALID: Invalid schedule settings' USING ERRCODE='23514';
  END IF;

  FOR game IN SELECT value FROM jsonb_array_elements(games) LOOP
    game_seq := game_seq + 1;
    home_ids := ARRAY(SELECT value::uuid FROM jsonb_array_elements_text(game->'homePoolPlayerIds'));
    away_ids := ARRAY(SELECT value::uuid FROM jsonb_array_elements_text(game->'awayPoolPlayerIds'));
    round_no := (game->>'round')::integer;
    IF jsonb_typeof(game->'id') IS DISTINCT FROM 'number'
      OR (game->>'id')::integer IS DISTINCT FROM game_seq
      OR jsonb_typeof(game->'round') IS DISTINCT FROM 'number'
      OR cardinality(home_ids) <> 2 OR cardinality(away_ids) <> 2
      OR (SELECT count(DISTINCT id) FROM unnest(home_ids || away_ids) id WHERE id=ANY(roster)) <> 4
      OR round_no IS NULL OR round_no < 1 OR round_no NOT BETWEEN previous_round AND previous_round+1 THEN
      RAISE EXCEPTION 'MIXER_INVALID: Invalid players or round' USING ERRCODE='23514';
    END IF;
    IF round_no <> previous_round THEN
      occupied := '{}';
      previous_round := round_no;
    END IF;
    IF occupied && (home_ids || away_ids) OR cardinality(occupied) >= 4*courts THEN
      RAISE EXCEPTION 'MIXER_INVALID: Round conflict' USING ERRCODE='23514';
    END IF;
    occupied := occupied || home_ids || away_ids;
    appearances := appearances || home_ids || away_ids;
    SELECT sum(CASE WHEN pool_player_id=ANY(home_ids) THEN rating ELSE -rating END),
      sum(rating_deviation*rating_deviation), max(rating)-min(rating)
      INTO delta,variance,spread FROM public.league_players
      WHERE league_id=league AND pool_player_id=ANY(home_ids || away_ids);
    probability := public.duel_standard_normal_cdf(delta / sqrt(250000.0+variance));
    -- The SQL normal CDF approximation differs slightly from Python at 0.
    IF spread > spread_limit OR greatest(probability,1-probability) > probability_limit+2e-8 THEN
      RAISE EXCEPTION 'MIXER_INVALID: Match balance limit exceeded' USING ERRCODE='23514';
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM unnest(roster) id WHERE cardinality(array_positions(appearances,id))
      NOT BETWEEN (4*game_count)/n AND (4*game_count+n-1)/n
  ) THEN RAISE EXCEPTION 'MIXER_INVALID: Unequal game counts' USING ERRCODE='23514'; END IF;

  IF EXISTS (
    WITH participants AS (
      SELECT game_no, side, player::uuid AS id
      FROM jsonb_array_elements(games) WITH ORDINALITY g(game,game_no)
      CROSS JOIN unnest(ARRAY['homePoolPlayerIds','awayPoolPlayerIds']) side
      CROSS JOIN jsonb_array_elements_text(g.game->side) player
    )
    SELECT 1 FROM participants a JOIN participants b ON a.game_no=b.game_no AND a.id < b.id
    GROUP BY a.id,b.id HAVING count(*) FILTER (WHERE a.side=b.side) > partner_limit
      OR count(*) FILTER (WHERE a.side<>b.side) > opponent_limit
  ) THEN RAISE EXCEPTION 'MIXER_INVALID: Meeting limit exceeded' USING ERRCODE='23514'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION pickle_private.validate_mixer_plan(uuid,jsonb) FROM PUBLIC,anon,authenticated;

-- Only the schedule writer and the existing unplayed-season deletion RPC
-- own setup changes. Result updates cannot change the players being scored.
CREATE FUNCTION pickle_private.guard_mixer_season()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF (NEW.mixer_plan, NEW.mixer_lineup_revision) IS DISTINCT FROM
    (OLD.mixer_plan, coalesce(OLD.mixer_lineup_revision,0))
    AND current_user IN ('anon','authenticated') THEN
    RAISE EXCEPTION 'MIXER_LOCKED: Use the schedule RPC' USING ERRCODE='23514';
  END IF;
  IF TG_OP='UPDATE' AND OLD.format='mixer' AND (
    NEW.league_id IS DISTINCT FROM OLD.league_id
    OR (OLD.status='archived' AND NEW.status<>'archived')
    OR (NEW.status='archived' AND EXISTS (
      SELECT 1 FROM public.matches WHERE season_id=OLD.id AND status='scheduled'
    ))
  ) THEN RAISE EXCEPTION 'MIXER_LOCKED: Invalid season transition' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER mixer_guard_season BEFORE INSERT OR UPDATE ON public.seasons
  FOR EACH ROW EXECUTE FUNCTION pickle_private.guard_mixer_season();

-- League prize defaults may already exist when a season changes format.
-- Archiving only awards Team Duel. Prevent configuring Free Style prizes.
CREATE FUNCTION pickle_private.guard_mixer_prizes()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF NEW.configured AND EXISTS (
    SELECT 1 FROM public.seasons WHERE id=NEW.season_id AND format='mixer'
  ) THEN
    RAISE EXCEPTION 'MIXER_LOCKED: Free Style has no season prizes' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER mixer_guard_prizes BEFORE INSERT OR UPDATE ON public.pickle_season_settings
  FOR EACH ROW EXECUTE FUNCTION pickle_private.guard_mixer_prizes();

CREATE FUNCTION pickle_private.guard_mixer_roster()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  target uuid;
  frozen boolean;
BEGIN
  IF TG_OP='UPDATE' AND NEW.season_id=OLD.season_id THEN
    IF TG_TABLE_NAME='players' THEN
      IF (NEW.id,NEW.team_id,NEW.pool_player_id,NEW.duel_rank,NEW.duel_tier) IS NOT DISTINCT FROM
        (OLD.id,OLD.team_id,OLD.pool_player_id,OLD.duel_rank,OLD.duel_tier) THEN RETURN NEW; END IF;
    END IF;
  END IF;
  FOR target IN SELECT DISTINCT id FROM unnest(ARRAY[OLD.season_id,NEW.season_id]) id WHERE id IS NOT NULL LOOP
    SELECT mixer_plan IS NOT NULL INTO frozen FROM public.seasons WHERE id=target AND format='mixer' FOR UPDATE;
    IF FOUND AND ((TG_TABLE_NAME='season_roster' AND frozen)
      OR (TG_TABLE_NAME<>'season_roster' AND current_user IN ('anon','authenticated'))) THEN
      RAISE EXCEPTION 'MIXER_LOCKED: Free Style membership is managed by its schedule' USING ERRCODE='23514';
    END IF;
  END LOOP;
  RETURN coalesce(NEW,OLD);
END;
$$;
CREATE TRIGGER mixer_guard_roster BEFORE INSERT OR UPDATE OR DELETE ON public.season_roster
  FOR EACH ROW EXECUTE FUNCTION pickle_private.guard_mixer_roster();
CREATE TRIGGER mixer_guard_players BEFORE INSERT OR UPDATE OR DELETE ON public.players
  FOR EACH ROW EXECUTE FUNCTION pickle_private.guard_mixer_roster();
CREATE TRIGGER mixer_guard_teams BEFORE INSERT OR UPDATE OR DELETE ON public.teams
  FOR EACH ROW EXECUTE FUNCTION pickle_private.guard_mixer_roster();

CREATE FUNCTION pickle_private.guard_mixer_match()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE season public.seasons;
BEGIN
  IF TG_OP='DELETE' THEN
    IF OLD.mixer_sequence_number IS NOT NULL AND current_user IN ('anon','authenticated') THEN
      RAISE EXCEPTION 'MIXER_LOCKED: Use unplayed season deletion' USING ERRCODE='23514';
    END IF;
    RETURN OLD;
  END IF;
  IF TG_OP='UPDATE' AND OLD.mixer_sequence_number IS NOT NULL AND
    (OLD.id, OLD.season_id, OLD.home_team_id, OLD.away_team_id, OLD.round_number, OLD.mixer_sequence_number)
    IS DISTINCT FROM
    (NEW.id, NEW.season_id, NEW.home_team_id, NEW.away_team_id, NEW.round_number, NEW.mixer_sequence_number) THEN
    RAISE EXCEPTION 'MIXER_LOCKED: Schedule is frozen' USING ERRCODE='23514';
  END IF;
  SELECT * INTO season FROM public.seasons WHERE id=NEW.season_id;
  IF season.format IS DISTINCT FROM 'mixer' THEN
    IF NEW.mixer_sequence_number IS NOT NULL THEN RAISE EXCEPTION 'MIXER_INVALID: Incorrect format' USING ERRCODE='23514'; END IF;
    RETURN NEW;
  END IF;
  IF season.status <> 'active' OR NEW.mixer_sequence_number IS NULL OR season.mixer_plan IS NULL
    OR (TG_OP='INSERT' AND current_user IN ('anon','authenticated'))
    OR (TG_OP='UPDATE' AND OLD.mixer_sequence_number IS NULL) THEN
    RAISE EXCEPTION 'MIXER_LOCKED: Invalid schedule change' USING ERRCODE='23514';
  END IF;
  IF TG_OP='UPDATE' AND (NEW.home_pool_player_ids, NEW.away_pool_player_ids)
    IS DISTINCT FROM (OLD.home_pool_player_ids, OLD.away_pool_player_ids)
    AND NOT pickle_private.duel_substitution_in_progress(OLD.id) THEN
    RAISE EXCEPTION 'MIXER_STALE: Reviewed lineup changed' USING ERRCODE='40001';
  END IF;
  IF NEW.status='completed' AND (NEW.home_score IS NULL OR NEW.away_score IS NULL) THEN
    RAISE EXCEPTION 'MIXER_INVALID: Both scores are required' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER mixer_guard_match BEFORE INSERT OR UPDATE OR DELETE ON public.matches
  FOR EACH ROW EXECUTE FUNCTION pickle_private.guard_mixer_match();

-- The deletion RPC snapshots every unplayed game before removing the schedule.
CREATE FUNCTION pickle_private.clear_mixer_plan()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.matches WHERE season_id=OLD.season_id) THEN
    RAISE EXCEPTION 'MIXER_LOCKED: Partial schedule deletion' USING ERRCODE='23514';
  END IF;
  UPDATE public.seasons SET mixer_plan=NULL, mixer_lineup_revision=0
    WHERE id=OLD.season_id AND mixer_plan IS NOT NULL;
  IF FOUND THEN DELETE FROM public.teams WHERE season_id=OLD.season_id; END IF;
  RETURN NULL;
END;
$$;
CREATE TRIGGER mixer_clear_plan AFTER DELETE ON public.matches
  FOR EACH ROW WHEN (OLD.mixer_sequence_number IS NOT NULL) EXECUTE FUNCTION pickle_private.clear_mixer_plan();

CREATE FUNCTION public.save_and_generate_mixer_plan_atomic(
  p_season_id uuid, p_plan jsonb, p_expected_rating_revision bigint,
  p_expected_rating_fingerprint text, p_expected_plan_hash text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  target public.seasons;
  league uuid;
  snapshot jsonb;
  home uuid;
  away uuid;
  total integer;
BEGIN
  PERFORM pickle_private.require_admin();
  SELECT league_id INTO league FROM public.seasons WHERE id=p_season_id;
  PERFORM pg_advisory_xact_lock(hashtextextended('league_replace_ratings:' || league::text,0));
  PERFORM 1 FROM public.rating_state WHERE league_id=league FOR UPDATE;
  PERFORM pg_advisory_xact_lock(hashtextextended('league_season_setup:' || p_season_id::text,0));
  SELECT s.* INTO target FROM public.seasons s JOIN public.leagues l ON l.id=s.league_id
    WHERE s.id=p_season_id AND s.league_id=league AND s.format='mixer'
      AND s.status='active' AND l.status='active' FOR UPDATE OF s FOR SHARE OF l;
  IF NOT FOUND THEN RAISE EXCEPTION 'MIXER_LOCKED: Active Free Style season required' USING ERRCODE='23514'; END IF;
  IF target.mixer_plan IS NOT NULL OR target.mixer_plan_hash IS DISTINCT FROM p_expected_plan_hash
    OR EXISTS (SELECT 1 FROM public.teams WHERE season_id=p_season_id) THEN
    RAISE EXCEPTION 'MIXER_STALE: Schedule already generated' USING ERRCODE='40001';
  END IF;
  PERFORM 1 FROM public.league_players WHERE league_id=league ORDER BY pool_player_id FOR SHARE;
  snapshot := public.league_duel_rating_snapshot(league);
  IF snapshot IS NULL OR (snapshot->>'revision')::bigint IS DISTINCT FROM p_expected_rating_revision
    OR snapshot->>'fingerprint' IS DISTINCT FROM p_expected_rating_fingerprint THEN
    RAISE EXCEPTION 'MIXER_STALE: Ratings changed' USING ERRCODE='40001';
  END IF;
  PERFORM pickle_private.validate_mixer_plan(p_season_id,p_plan);
  INSERT INTO public.teams(season_id,name,color) VALUES(p_season_id,'Side A','#15803d') RETURNING id INTO home;
  INSERT INTO public.teams(season_id,name,color) VALUES(p_season_id,'Side B','#1d4ed8') RETURNING id INTO away;
  INSERT INTO public.players(season_id,team_id,pool_player_id,name)
    SELECT p_season_id,home,p.id,p.name FROM public.season_roster r
    JOIN public.player_pool p ON p.id=r.pool_player_id WHERE r.season_id=p_season_id;
  UPDATE public.seasons SET mixer_plan=p_plan,live_court_count=(p_plan#>>'{settings,courtCount}')::integer
    WHERE id=p_season_id;
  INSERT INTO public.matches(season_id,home_team_id,away_team_id,round_number,mixer_sequence_number,
    home_pool_player_ids,away_pool_player_ids,status)
    SELECT p_season_id,home,away,(game->>'round')::integer,(game->>'id')::integer,
      ARRAY(SELECT value::uuid FROM jsonb_array_elements_text(game->'homePoolPlayerIds')),
      ARRAY(SELECT value::uuid FROM jsonb_array_elements_text(game->'awayPoolPlayerIds')),'scheduled'
    FROM jsonb_array_elements(p_plan->'games') g(game);
  GET DIAGNOSTICS total = ROW_COUNT;
  RETURN jsonb_build_object('hash',md5(p_plan::text),'count',total);
END;
$$;

CREATE FUNCTION public.mixer_match_bet_count(p_match_id uuid)
RETURNS integer LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM pickle_private.require_admin();
  RETURN (SELECT count(*)::integer FROM public.pickle_bets
    WHERE match_id=p_match_id AND state IN ('open','accepted','review'));
END;
$$;

CREATE FUNCTION public.replace_mixer_match_player(
  p_match_id uuid, p_outgoing_player_id uuid, p_incoming_player_id uuid,
  p_expected_home uuid[], p_expected_away uuid[],
  p_expected_bet_count integer, p_expected_lineup_revision integer
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  target public.matches;
  league uuid;
  season uuid;
  revision integer;
  participants uuid[];
BEGIN
  PERFORM pickle_private.require_admin();
  SELECT m.season_id,s.league_id INTO season,league FROM public.matches m
    JOIN public.seasons s ON s.id=m.season_id WHERE m.id=p_match_id;
  PERFORM pg_advisory_xact_lock(hashtextextended('league_replace_ratings:' || league::text,0));
  IF NOT pg_try_advisory_xact_lock(hashtextextended('sdsap_live_queue:' || season::text,0)) THEN
    RAISE lock_not_available;
  END IF;
  SELECT s.mixer_lineup_revision INTO revision FROM public.seasons s JOIN public.leagues l ON s.league_id=l.id
    WHERE s.id=season AND s.format='mixer' AND s.status='active' AND l.status='active' AND l.id=league
    FOR UPDATE OF s NOWAIT FOR SHARE OF l NOWAIT;
  IF NOT FOUND THEN RAISE EXCEPTION 'MIXER_LOCKED: Active season required' USING ERRCODE='23514'; END IF;
  SELECT * INTO target FROM public.matches WHERE id=p_match_id AND season_id=season FOR UPDATE NOWAIT;
  IF NOT FOUND OR target.status<>'scheduled' OR target.live_status='playing'
    OR target.result_recorded_at IS NOT NULL OR EXISTS (SELECT 1 FROM public.rating_history WHERE match_id=p_match_id) THEN
    RAISE EXCEPTION 'MIXER_LOCKED: Match already started' USING ERRCODE='23514';
  END IF;
  PERFORM 1 FROM public.pickle_bets WHERE match_id=p_match_id FOR UPDATE NOWAIT;
  IF target.home_pool_player_ids IS DISTINCT FROM p_expected_home
    OR target.away_pool_player_ids IS DISTINCT FROM p_expected_away
    OR revision IS DISTINCT FROM p_expected_lineup_revision
    OR public.mixer_match_bet_count(p_match_id) IS DISTINCT FROM p_expected_bet_count THEN
    RAISE EXCEPTION 'MIXER_STALE: Review current lineup and bets' USING ERRCODE='40001';
  END IF;

  participants := public.league_match_participant_ids(target);
  IF p_outgoing_player_id IS NULL OR NOT p_outgoing_player_id=ANY(participants)
    OR p_incoming_player_id=ANY(participants)
    OR NOT EXISTS (
      SELECT 1 FROM public.players p JOIN public.league_players lp ON lp.pool_player_id=p.pool_player_id
      WHERE p.season_id=season AND lp.league_id=league AND lp.status='active'
        AND p.pool_player_id=p_incoming_player_id FOR SHARE OF lp NOWAIT
    ) OR EXISTS (
      SELECT 1 FROM public.matches m WHERE m.season_id=season AND m.live_status='playing'
        AND p_incoming_player_id=ANY(public.league_match_participant_ids(m))
    ) THEN RAISE EXCEPTION 'MIXER_INELIGIBLE: Choose an available roster member' USING ERRCODE='23514';
  END IF;
  participants := array_replace(participants,p_outgoing_player_id,p_incoming_player_id);
  IF target.live_status='up_next' AND (
    (SELECT count(*) FROM public.players WHERE season_id=season AND is_present AND pool_player_id=ANY(participants))<>4
    OR EXISTS (SELECT 1 FROM public.matches m WHERE m.season_id=season AND m.live_status='playing'
      AND participants && public.league_match_participant_ids(m))
  ) THEN target.live_status:='available'; END IF;

  -- The match betting trigger voids affected active bets and rejects settled lineups.
  INSERT INTO pickle_private.duel_substitution_context VALUES(txid_current(),p_match_id);
  UPDATE public.matches SET home_pool_player_ids=participants[1:2],away_pool_player_ids=participants[3:4],
    live_status=target.live_status WHERE id=p_match_id;
  DELETE FROM pickle_private.duel_substitution_context WHERE transaction_id=txid_current() AND match_id=p_match_id;
  UPDATE public.seasons SET mixer_lineup_revision=revision+1 WHERE id=season;
EXCEPTION WHEN lock_not_available THEN
  RAISE EXCEPTION 'MIXER_STALE: Match operations in progress' USING ERRCODE='40001';
END;
$$;

REVOKE ALL ON FUNCTION public.save_and_generate_mixer_plan_atomic(uuid,jsonb,bigint,text,text),
  public.mixer_match_bet_count(uuid),public.replace_mixer_match_player(uuid,uuid,uuid,uuid[],uuid[],integer,integer)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.save_and_generate_mixer_plan_atomic(uuid,jsonb,bigint,text,text),
  public.mixer_match_bet_count(uuid),public.replace_mixer_match_player(uuid,uuid,uuid,uuid[],uuid[],integer,integer)
  TO authenticated;
