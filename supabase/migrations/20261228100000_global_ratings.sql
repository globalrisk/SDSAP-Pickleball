-- Preserve one seed per shared identity. Later memberships must never reseed a replay.
CREATE TABLE public.global_rating_seeds (
  pool_player_id uuid PRIMARY KEY REFERENCES public.player_pool(id) ON DELETE CASCADE,
  initial_rating double precision NOT NULL
);
CREATE TABLE public.global_rating_state (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  revision bigint NOT NULL DEFAULT 0,
  initialized boolean NOT NULL DEFAULT false
);
INSERT INTO public.global_rating_state DEFAULT VALUES;
-- Only broadcast the revision, never individual global history rows.
ALTER PUBLICATION supabase_realtime ADD TABLE public.global_rating_state;
CREATE TABLE public.global_skills (
  pool_player_id uuid PRIMARY KEY REFERENCES public.global_rating_seeds ON DELETE CASCADE,
  rating double precision NOT NULL,
  rating_deviation double precision NOT NULL CHECK (rating_deviation > 0)
);
CREATE TABLE public.global_rating_history (
  sequence integer PRIMARY KEY,
  pool_player_id uuid NOT NULL REFERENCES public.global_rating_seeds ON DELETE CASCADE,
  match_id uuid REFERENCES public.matches ON DELETE CASCADE,
  rating double precision NOT NULL,
  rating_deviation double precision NOT NULL,
  recorded_at timestamptz NOT NULL,
  UNIQUE (match_id, pool_player_id)
);

DO $$
BEGIN
  IF EXISTS (
    SELECT pool_player_id FROM (
      SELECT *, rank() OVER (PARTITION BY pool_player_id ORDER BY created_at) AS position
      FROM public.league_players
    ) memberships WHERE position = 1 GROUP BY pool_player_id HAVING count(DISTINCT initial_rating) > 1
  ) THEN
    RAISE EXCEPTION 'Resolve conflicting first membership ratings before migration';
  END IF;
END $$;
INSERT INTO public.global_rating_seeds
SELECT DISTINCT ON (pool_player_id) pool_player_id, initial_rating
FROM public.league_players ORDER BY pool_player_id, created_at, league_id;

CREATE FUNCTION public.capture_global_seed() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.global_rating_seeds VALUES (NEW.pool_player_id, NEW.initial_rating)
    ON CONFLICT DO NOTHING;
  UPDATE public.global_rating_state SET revision = revision + 1 WHERE singleton;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.capture_global_seed() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER capture_global_seed AFTER INSERT ON public.league_players
FOR EACH ROW EXECUTE FUNCTION public.capture_global_seed();

ALTER TABLE public.global_rating_seeds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.global_rating_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.global_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.global_rating_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.global_rating_seeds, public.global_rating_state, public.global_skills,
  public.global_rating_history FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.global_rating_seeds, public.global_rating_state, public.global_skills TO authenticated;
CREATE POLICY read_seeds ON public.global_rating_seeds FOR SELECT TO authenticated USING ((select auth.jwt()->'app_metadata'->>'role') = 'admin');
CREATE POLICY read_state ON public.global_rating_state FOR SELECT TO authenticated USING ((select auth.jwt()->'app_metadata'->>'role') = 'admin');
CREATE POLICY read_skills ON public.global_skills FOR SELECT TO authenticated USING ((select auth.jwt()->'app_metadata'->>'role') = 'admin');
GRANT UPDATE ON public.global_rating_state TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.global_skills, public.global_rating_history TO authenticated;
CREATE POLICY update_global_state ON public.global_rating_state FOR UPDATE TO authenticated
  USING ((select auth.jwt()->'app_metadata'->>'role') = 'admin');
CREATE POLICY write_global_skills ON public.global_skills FOR ALL TO authenticated
  USING ((select auth.jwt()->'app_metadata'->>'role') = 'admin');
CREATE POLICY write_global_history ON public.global_rating_history FOR ALL TO authenticated
  USING ((select auth.jwt()->'app_metadata'->>'role') = 'admin');

-- Existing save and Pickle correction RPCs already forward this JSON argument
-- within their transaction. Require the combined snapshot after first backfill.
CREATE OR REPLACE FUNCTION public.replace_ratings_atomic(
  p_league_id uuid,
  p_history_rows jsonb,
  p_player_ratings jsonb,
  p_expected_revision bigint
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  history_count integer;
  rating_count integer;
  updated_count integer;
  next_revision bigint;
  shared jsonb := p_player_ratings->'global';
BEGIN
  IF shared IS NOT NULL THEN
    p_player_ratings := p_player_ratings->'local';
  END IF;
  IF jsonb_typeof(p_history_rows) IS DISTINCT FROM 'array'
    OR jsonb_typeof(p_player_ratings) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Rating replacement payloads must be arrays';
  END IF;

  SELECT count(*) INTO history_count FROM jsonb_array_elements(p_history_rows);
  SELECT count(*) INTO rating_count FROM jsonb_array_elements(p_player_ratings);
  IF history_count = 0 OR rating_count = 0 THEN
    RAISE EXCEPTION 'Rating replacement payloads cannot be empty';
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended('league_replace_ratings:' || p_league_id::text, 0)
  );
  next_revision := public.claim_rating_revision(p_league_id, p_expected_revision);

  IF shared IS NULL THEN
    UPDATE public.global_rating_state SET revision = revision + 1
    WHERE singleton AND NOT initialized;
    IF NOT FOUND THEN RAISE EXCEPTION 'Global ratings required. Refresh the app.'; END IF;
  ELSE
    UPDATE public.global_rating_state SET revision = revision + 1, initialized = true
    WHERE singleton AND revision = (shared->>'expectedRevision')::bigint;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Rating revision conflict: global replay changed' USING ERRCODE = '40001';
    END IF;
    IF jsonb_typeof(shared->'historyRows') IS DISTINCT FROM 'array'
      OR jsonb_typeof(shared->'playerRatings') IS DISTINCT FROM 'array'
      OR jsonb_array_length(shared->'historyRows') = 0
      OR jsonb_array_length(shared->'playerRatings') <> (SELECT count(*) FROM public.global_rating_seeds)
    THEN RAISE EXCEPTION 'Incomplete global rating replacement'; END IF;

    INSERT INTO public.global_skills AS skill (pool_player_id, rating, rating_deviation)
    SELECT id, rating, rating_deviation FROM jsonb_to_recordset(shared->'playerRatings')
      AS r(id uuid, rating double precision, rating_deviation double precision)
    ON CONFLICT (pool_player_id) DO UPDATE
      SET rating = excluded.rating, rating_deviation = excluded.rating_deviation
      WHERE (skill.rating, skill.rating_deviation) IS DISTINCT FROM (excluded.rating, excluded.rating_deviation);

    DELETE FROM public.global_rating_history WHERE sequence IS NOT NULL;
    INSERT INTO public.global_rating_history
    SELECT sequence, pool_player_id, match_id, rating, rating_deviation, recorded_at
    FROM jsonb_to_recordset(shared->'historyRows') AS r(
      sequence integer, pool_player_id uuid, match_id uuid, rating double precision,
      rating_deviation double precision, recorded_at timestamptz
    );
  END IF;

  DELETE FROM public.rating_history WHERE league_id = p_league_id;

  INSERT INTO public.rating_history (
    league_id, pool_player_id, match_id, rating,
    rating_deviation, sequence, recorded_at
  )
  SELECT
    p_league_id, row.pool_player_id, row.match_id, row.rating,
    row.rating_deviation, row.sequence, row.recorded_at
  FROM jsonb_to_recordset(p_history_rows) AS row(
    pool_player_id uuid,
    match_id uuid,
    rating double precision,
    rating_deviation double precision,
    sequence integer,
    recorded_at timestamptz
  );

  UPDATE public.league_players AS player
  SET
    rating = replacement.rating,
    rating_deviation = replacement.rating_deviation,
    volatility = replacement.volatility
  FROM jsonb_to_recordset(p_player_ratings) AS replacement(
    id uuid,
    rating double precision,
    rating_deviation double precision,
    volatility double precision
  )
  WHERE player.league_id = p_league_id
    AND player.pool_player_id = replacement.id;

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  IF updated_count <> rating_count THEN
    RAISE EXCEPTION 'Expected to update % league players, updated %',
      rating_count, updated_count;
  END IF;

  RETURN next_revision;
END;
$$;
