-- Introduce 'balanced' ranked RP scoring (aligned with BRONZE_START = 1000):
--   * New seasons open with Silver II baseline (1300 RP at 1500 skill),
--     soft-compressed toward 1300 while staying at least 50 RP below skill:
--       opening(rating) = LEAST(rating - 50, 1300 + 0.5 * (rating - 1500))
--   * Currently active open 'climb' seasons are upgraded in place by inverting
--     climbOpening(r) = LEAST(r - 50, 1400 + 0.5 * (r - 1500)) to recover each
--     player's exact opening skill r (c <= 1350 -> r = c + 50; else r = 2c - 1300)
--     and re-applying balancedOpening(r).
--   * Closed seasons retain their original scoring_version, openings, and final_rows.

ALTER TABLE public.ranked_seasons
  DROP CONSTRAINT IF EXISTS ranked_seasons_scoring_version_check;

ALTER TABLE public.ranked_seasons
  ADD CONSTRAINT ranked_seasons_scoring_version_check
  CHECK (scoring_version IN ('legacy', 'convergence', 'climb', 'balanced'));

ALTER TABLE public.ranked_seasons
  ALTER COLUMN scoring_version SET DEFAULT 'balanced';

CREATE OR REPLACE FUNCTION public.manage_ranked_season(
  p_league uuid,
  p_number integer,
  p_revision bigint,
  p_final jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  latest public.ranked_seasons;
BEGIN
  PERFORM pickle_private.require_admin();
  PERFORM pg_advisory_xact_lock(hashtextextended('league_replace_ratings:' || p_league::text, 0));
  PERFORM 1 FROM public.leagues WHERE id = p_league AND status = 'active' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'League is not active';
  END IF;
  IF p_revision IS NULL OR (SELECT revision FROM public.rating_state WHERE league_id = p_league FOR UPDATE) IS DISTINCT FROM p_revision THEN
    RAISE EXCEPTION 'Results changed. Review standings again.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.matches m
    JOIN public.seasons s ON s.id = m.season_id
    WHERE s.league_id = p_league
      AND s.status = 'active'
    GROUP BY m.season_id
    HAVING bool_or(m.status = 'completed' OR m.live_status = 'playing')
       AND bool_or(m.status = 'scheduled')
  ) THEN
    RAISE EXCEPTION 'Finish the current tournament first.';
  END IF;

  SELECT * INTO latest
  FROM public.ranked_seasons
  WHERE league_id = p_league
  ORDER BY number DESC
  LIMIT 1;

  IF p_final IS NULL THEN
    IF p_number <> coalesce(latest.number, 0) + 1 OR (latest.number IS NOT NULL AND latest.ended_at IS NULL) THEN
      RAISE EXCEPTION 'A season is already open or the preview is outdated.';
    END IF;
    INSERT INTO public.ranked_seasons(league_id, number, started_at, openings)
    SELECT
      p_league,
      p_number,
      clock_timestamp(),
      coalesce(
        jsonb_object_agg(
          pool_player_id,
          LEAST(rating - 50, 1300 + 0.5 * (rating - 1500))
        ),
        '{}'::jsonb
      )
    FROM public.league_players
    WHERE league_id = p_league;
  ELSE
    IF latest.number IS DISTINCT FROM p_number OR latest.ended_at IS NOT NULL THEN
      RAISE EXCEPTION 'This season is no longer active.';
    END IF;
    IF jsonb_typeof(p_final) <> 'array'
       OR (SELECT count(*) FROM public.league_players WHERE league_id = p_league) <> jsonb_array_length(p_final)
       OR EXISTS (
         SELECT 1
         FROM public.league_players lp
         WHERE lp.league_id = p_league
           AND NOT EXISTS (
             SELECT 1
             FROM jsonb_array_elements(p_final) r
             WHERE r->>'id' = lp.pool_player_id::text
               AND (r->'ranked'->>'q')::int = p_number
               AND jsonb_typeof(r->'ranked'->'rp') = 'number'
           )
       ) THEN
      RAISE EXCEPTION 'Incomplete final standings. Refresh and review.';
    END IF;
    UPDATE public.ranked_seasons
    SET ended_at = clock_timestamp(), final_rows = p_final
    WHERE league_id = p_league
      AND number = p_number
      AND ended_at IS NULL;
  END IF;
END
$$;

REVOKE ALL ON FUNCTION public.manage_ranked_season(uuid, integer, bigint, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.manage_ranked_season(uuid, integer, bigint, jsonb) TO authenticated;

UPDATE public.ranked_seasons rs
SET
  scoring_version = 'balanced',
  openings = coalesce(
    (
      SELECT jsonb_object_agg(
        entry.key,
        to_jsonb(
          LEAST(
            recovered.rating - 50,
            1300 + 0.5 * (recovered.rating - 1500)
          )
        )
      )
      FROM jsonb_each_text(rs.openings) AS entry(key, value)
      CROSS JOIN LATERAL (
        SELECT CASE
          WHEN entry.value::numeric <= 1350 THEN entry.value::numeric + 50
          ELSE 2 * entry.value::numeric - 1300
        END AS rating
      ) AS recovered
    ),
    '{}'::jsonb
  )
WHERE rs.ended_at IS NULL
  AND rs.scoring_version = 'climb';
