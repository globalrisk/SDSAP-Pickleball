DROP TRIGGER mixer_guard_prizes ON public.pickle_season_settings;
DROP FUNCTION pickle_private.guard_mixer_prizes();

ALTER TABLE public.pickle_season_settings
  ADD COLUMN first_prize numeric CHECK (first_prize BETWEEN 0 AND 1000000000000 AND mod(first_prize,1000)=0),
  ADD COLUMN second_prize numeric CHECK (second_prize BETWEEN 0 AND 1000000000000 AND mod(second_prize,1000)=0),
  ADD COLUMN third_prize numeric CHECK (third_prize BETWEEN 0 AND 1000000000000 AND mod(third_prize,1000)=0),
  ADD CONSTRAINT complete_podium CHECK (num_nonnulls(first_prize,second_prize,third_prize) IN (0,3));

CREATE OR REPLACE FUNCTION public.pickle_settings(p_league_id uuid, p_season_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'defaults', jsonb_build_object('matchPrize', COALESCE(l.match_prize,0)::text, 'championPrize', COALESCE(l.champion_prize,0)::text),
    'season', CASE WHEN s.season_id IS NULL THEN NULL ELSE jsonb_build_object(
      'matchPrize',s.match_prize::text,'championPrize',s.champion_prize::text,'configured',s.configured,
      'firstPrize',s.first_prize::text,'secondPrize',s.second_prize::text,'thirdPrize',s.third_prize::text) END)
  FROM (SELECT 1) AS singleton
  LEFT JOIN public.pickle_league_settings l ON l.league_id = p_league_id
  LEFT JOIN public.pickle_season_settings s ON s.season_id = p_season_id
    AND EXISTS (SELECT 1 FROM public.seasons WHERE id = p_season_id AND league_id = p_league_id);
$$;

CREATE OR REPLACE FUNCTION public.guard_pickle_source() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE target uuid; old_target uuid; league uuid; state text;
BEGIN
  IF TG_TABLE_NAME = 'seasons' THEN
    target := COALESCE(NEW.id, OLD.id);
    old_target := target;
  ELSE
    target := COALESCE(NEW.season_id, OLD.season_id);
    old_target := CASE WHEN TG_OP <> 'INSERT' THEN OLD.season_id ELSE target END;
  END IF;
  FOR target IN SELECT DISTINCT id FROM unnest(ARRAY[target, old_target]) AS id ORDER BY id LOOP
    SELECT league_id INTO league FROM public.seasons WHERE id = target;
    IF league IS NULL THEN CONTINUE; END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('league_replace_ratings:' || league::text, 0));
    IF TG_TABLE_NAME <> 'seasons' THEN
      SELECT status INTO state FROM public.seasons WHERE id = target FOR UPDATE;
    END IF;
    IF EXISTS (SELECT 1 FROM public.pickle_awards WHERE season_id = target) THEN
      -- Shared identity renames synchronize display names in historical rosters.
      IF TG_TABLE_NAME = 'players' AND TG_OP = 'UPDATE' AND
        (to_jsonb(NEW) - 'name') = (to_jsonb(OLD) - 'name') THEN RETURN NEW; END IF;
      -- Award receipt is inserted immediately before the first archive update.
      IF TG_TABLE_NAME = 'seasons' AND TG_OP = 'UPDATE' AND to_jsonb(OLD)->>'status' = 'active'
        AND to_jsonb(NEW)->>'status' = 'archived' AND
        (to_jsonb(NEW) - 'mixer_plan_hash' - 'status' - 'ends_at') = (to_jsonb(OLD) - 'mixer_plan_hash' - 'status' - 'ends_at') THEN
        RETURN NEW;
      END IF;
      RAISE EXCEPTION 'PICKLE_FINAL: Awarded season results, roster and settings are final' USING ERRCODE = '23514';
    END IF;
  END LOOP;
  IF TG_TABLE_NAME = 'seasons' AND TG_OP = 'UPDATE' AND to_jsonb(OLD)->>'status' = 'active'
    AND to_jsonb(NEW)->>'status' = 'archived' AND to_jsonb(OLD)->>'format' IN ('team_duel','mixer') THEN
    RAISE EXCEPTION 'PICKLE_ARCHIVE_RPC: Archive prize seasons through archive_season_with_pickle_points' USING ERRCODE = '23514';
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$;

CREATE OR REPLACE FUNCTION public.pickle_season_preview(p_season_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  receipt jsonb;
  season public.seasons;
  prizes public.pickle_season_settings;
  podium jsonb;
  remaining integer;
  total integer;
  results jsonb;
BEGIN
  SELECT a.receipt INTO receipt FROM public.pickle_awards a WHERE season_id=p_season_id;
  IF FOUND THEN RETURN receipt || jsonb_build_object('awarded',true); END IF;
  SELECT * INTO season FROM public.seasons WHERE id=p_season_id;
  IF season.format='mixer' THEN
    SELECT * INTO prizes FROM public.pickle_season_settings WHERE season_id=p_season_id;
    SELECT count(*), count(*) FILTER (WHERE status='scheduled'),
      jsonb_agg(jsonb_build_array(id,status,winner_team_id,home_score,away_score,
        home_pool_player_ids,away_pool_player_ids) ORDER BY id)
      INTO total,remaining,results FROM public.matches WHERE season_id=p_season_id;

    -- Match computeMixerStandings using the actual pairs and competition ranks.
    WITH appearances AS (
      SELECT player.id, (m.winner_team_id=side.team)::integer AS won,
        side.scored, side.scored-side.conceded AS margin
      FROM public.matches m
      CROSS JOIN LATERAL (VALUES
        (m.home_team_id,m.home_pool_player_ids,m.home_score,m.away_score),
        (m.away_team_id,m.away_pool_player_ids,m.away_score,m.home_score)
      ) side(team,ids,scored,conceded)
      CROSS JOIN LATERAL unnest(side.ids) player(id)
      WHERE m.season_id=p_season_id AND m.status='completed'
        AND m.winner_team_id IS NOT NULL AND m.home_score IS NOT NULL AND m.away_score IS NOT NULL
    ), ranked AS (
      SELECT id, rank() OVER (ORDER BY avg(won) DESC, avg(margin) DESC, avg(scored) DESC) AS place
      FROM appearances GROUP BY id
    ), winners AS (
      SELECT r.id,p.name,r.place,coalesce(CASE r.place WHEN 1 THEN prizes.first_prize
        WHEN 2 THEN prizes.second_prize WHEN 3 THEN prizes.third_prize END,0) AS amount
      FROM ranked r JOIN public.players p ON p.pool_player_id=r.id AND p.season_id=p_season_id
      WHERE r.place<=3
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'rank',place,'amount',amount::text)
      ORDER BY place,id),'[]'::jsonb) INTO podium FROM winners;

    receipt := jsonb_build_object('seasonId',season.id,'seasonName',season.name,'leagueId',season.league_id,
      'configured',prizes.first_prize IS NOT NULL,'complete',total>0 AND remaining=0,'valid',true,
      'remaining',remaining,'totalMatches',total,'squads','[]'::jsonb,'podium',podium,
      'matchPrize','0','championPrize','0','awarded',false);
    RETURN receipt || jsonb_build_object('fingerprint',md5(jsonb_build_array(receipt,results,
      prizes.first_prize,prizes.second_prize,prizes.third_prize)::text));
  END IF;
  RETURN public.calculate_pickle_preview(p_season_id) || jsonb_build_object('awarded',false);
END $$;

CREATE OR REPLACE FUNCTION public.archive_season_with_pickle_points(p_season_id uuid, p_expected_preview text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE season public.seasons; preview jsonb; league uuid;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->'app_metadata'->>'role','') <> 'admin' THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
  SELECT league_id INTO league FROM public.seasons WHERE id=p_season_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Season not found'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('league_replace_ratings:' || league::text,0));
  SELECT * INTO season FROM public.seasons WHERE id=p_season_id FOR UPDATE;
  SELECT receipt INTO preview FROM public.pickle_awards WHERE season_id=p_season_id;
  IF FOUND THEN RETURN jsonb_build_object('season',to_jsonb(season),'receipt',preview); END IF;
  IF season.status <> 'active' THEN RAISE EXCEPTION 'PICKLE_ARCHIVED: Existing archived seasons are not eligible for new awards'; END IF;
  IF season.format='mixer' THEN
    preview := public.pickle_season_preview(p_season_id);
    IF NOT (preview->>'complete')::boolean OR NOT (preview->>'configured')::boolean THEN
      RAISE EXCEPTION 'PICKLE_NOT_READY: Save podium prizes and resolve all matches' USING ERRCODE='23514';
    END IF;
    IF p_expected_preview IS DISTINCT FROM preview->>'fingerprint' THEN
      RAISE EXCEPTION 'PICKLE_STALE: Review podium prizes again' USING ERRCODE='40001';
    END IF;
    INSERT INTO public.pickle_awards(season_id,league_id,awarded_by,receipt)
      VALUES(p_season_id,league,auth.uid(),preview);
    INSERT INTO public.pickle_allocations(season_id,pool_player_id,team_id,amount)
      SELECT p_season_id,w.id,p.team_id,w.amount
      FROM jsonb_to_recordset(preview->'podium') w(id uuid,amount numeric)
      JOIN public.players p ON p.season_id=p_season_id AND p.pool_player_id=w.id
      WHERE w.amount>0 ORDER BY w.id;
  ELSIF season.format='team_duel' THEN
    preview := public.calculate_pickle_preview(p_season_id);
    IF p_expected_preview IS NULL OR p_expected_preview <> preview->>'fingerprint' THEN
      RAISE EXCEPTION 'PICKLE_STALE: Results or prizes changed. Review the distribution again' USING ERRCODE='40001'; END IF;
    PERFORM public.write_pickle_award(p_season_id,preview);
  END IF;
  UPDATE public.seasons SET status='archived',ends_at=now() WHERE id=p_season_id RETURNING * INTO season;
  RETURN jsonb_build_object('season',to_jsonb(season),'receipt',preview);
END $$;

CREATE OR REPLACE FUNCTION public.pickle_contributions(p_league_id uuid,p_player_id uuid)
RETURNS TABLE(season_id uuid,season_name text,league_name text,team_name text,amount text,awarded_at timestamptz)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT a.season_id,s.name,l.name,CASE WHEN s.format='mixer' THEN 'Free Style' ELSE t.name END,a.amount::text,r.awarded_at
  FROM public.pickle_allocations a JOIN public.pickle_awards r ON r.season_id=a.season_id
  JOIN public.seasons s ON s.id=a.season_id JOIN public.leagues l ON l.id=r.league_id
  JOIN public.teams t ON t.id=a.team_id
  WHERE r.league_id=p_league_id AND a.pool_player_id=p_player_id
  ORDER BY r.awarded_at DESC,a.season_id;
$$;
