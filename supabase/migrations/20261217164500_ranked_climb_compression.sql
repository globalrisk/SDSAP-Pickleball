-- Soft-compress 'climb' season openings toward 1500 (50% above 1400, capped at
-- rating - 50 so lower-rated players never open above their hidden skill):
--   opening(rating) = LEAST(rating - 50, 1400 + 0.5 * (rating - 1500))
-- Upgrades any currently active 'climb' season whose openings were stored at
-- rating - 200 by reconstructing rating = opening + 200 first.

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
          LEAST(rating - 50, 1400 + 0.5 * (rating - 1500))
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
SET openings = coalesce(
  (
    SELECT jsonb_object_agg(
      entry.key,
      to_jsonb(
        LEAST(
          (entry.value::numeric + 200) - 50,
          1400 + 0.5 * ((entry.value::numeric + 200) - 1500)
        )
      )
    )
    FROM jsonb_each_text(rs.openings) AS entry(key, value)
  ),
  '{}'::jsonb
)
WHERE rs.ended_at IS NULL
  AND rs.scoring_version = 'climb';
