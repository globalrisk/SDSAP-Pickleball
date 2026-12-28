-- Align ranked RP expected win probabilities and completed-match probabilities
-- with pre-match global TrueSkill without exposing global rating tables to
-- non-admin clients.

CREATE INDEX IF NOT EXISTS global_rating_history_player_sequence_idx
  ON public.global_rating_history (pool_player_id, sequence DESC)
  INCLUDE (rating, rating_deviation);

-- Completed matches use their exact pre-match global TrueSkill snapshots from
-- global_rating_history (preserving pre-game odds even after later matches);
-- scheduled/playing matches and matches without global history fall back to
-- current effective global skills.
CREATE OR REPLACE FUNCTION public.season_match_win_probabilities(p_season_id uuid)
RETURNS TABLE(match_id uuid, home_win_probability double precision)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH target_season AS (
    SELECT id, league_id
    FROM public.seasons
    WHERE id = p_season_id
  ),
  effective_skills AS (
    SELECT
      lp.pool_player_id,
      coalesce(
        skill.rating,
        CASE
          WHEN seed.pool_player_id IS NOT NULL
            AND (state.initialized OR seed.initial_rating <> lp.initial_rating)
          THEN seed.initial_rating
          ELSE lp.rating
        END
      ) AS rating,
      coalesce(
        skill.rating_deviation,
        CASE
          WHEN seed.pool_player_id IS NOT NULL
            AND (state.initialized OR seed.initial_rating <> lp.initial_rating)
          THEN 275.0
          ELSE lp.rating_deviation
        END
      ) AS rating_deviation
    FROM target_season ts
    JOIN public.league_players lp ON lp.league_id = ts.league_id
    CROSS JOIN public.global_rating_state state
    LEFT JOIN public.global_rating_seeds seed ON seed.pool_player_id = lp.pool_player_id
    LEFT JOIN public.global_skills skill ON skill.pool_player_id = lp.pool_player_id
  ),
  match_sides AS (
    SELECT
      m.id AS match_id,
      m.status,
      CASE
        WHEN m.mixer_sequence_number IS NOT NULL OR m.duel_sequence_number IS NOT NULL
          THEN coalesce(m.home_pool_player_ids, '{}'::uuid[])
        WHEN m.home_pool_player_ids IS NOT NULL AND cardinality(m.home_pool_player_ids) > 0
          THEN m.home_pool_player_ids
        ELSE coalesce(
          (SELECT array_agg(p.pool_player_id) FROM public.players p WHERE p.team_id = m.home_team_id),
          '{}'::uuid[]
        )
      END AS home_ids,
      CASE
        WHEN m.mixer_sequence_number IS NOT NULL OR m.duel_sequence_number IS NOT NULL
          THEN coalesce(m.away_pool_player_ids, '{}'::uuid[])
        WHEN m.away_pool_player_ids IS NOT NULL AND cardinality(m.away_pool_player_ids) > 0
          THEN m.away_pool_player_ids
        ELSE coalesce(
          (SELECT array_agg(p.pool_player_id) FROM public.players p WHERE p.team_id = m.away_team_id),
          '{}'::uuid[]
        )
      END AS away_ids
    FROM target_season ts
    JOIN public.matches m ON m.season_id = ts.id
  ),
  side_stats AS (
    SELECT
      ms.match_id,
      CASE
        WHEN ms.status = 'completed'
          AND pre_home.player_count = cardinality(ms.home_ids)
          AND pre_away.player_count = cardinality(ms.away_ids)
          AND pre_home.player_count > 0
          AND pre_away.player_count > 0
        THEN pre_home.player_count
        ELSE live_home.player_count
      END AS home_count,
      CASE
        WHEN ms.status = 'completed'
          AND pre_home.player_count = cardinality(ms.home_ids)
          AND pre_away.player_count = cardinality(ms.away_ids)
          AND pre_home.player_count > 0
          AND pre_away.player_count > 0
        THEN pre_home.rating_sum
        ELSE live_home.rating_sum
      END AS home_rating_sum,
      CASE
        WHEN ms.status = 'completed'
          AND pre_home.player_count = cardinality(ms.home_ids)
          AND pre_away.player_count = cardinality(ms.away_ids)
          AND pre_home.player_count > 0
          AND pre_away.player_count > 0
        THEN pre_home.variance_sum
        ELSE live_home.variance_sum
      END AS home_variance_sum,
      CASE
        WHEN ms.status = 'completed'
          AND pre_home.player_count = cardinality(ms.home_ids)
          AND pre_away.player_count = cardinality(ms.away_ids)
          AND pre_home.player_count > 0
          AND pre_away.player_count > 0
        THEN pre_away.player_count
        ELSE live_away.player_count
      END AS away_count,
      CASE
        WHEN ms.status = 'completed'
          AND pre_home.player_count = cardinality(ms.home_ids)
          AND pre_away.player_count = cardinality(ms.away_ids)
          AND pre_home.player_count > 0
          AND pre_away.player_count > 0
        THEN pre_away.rating_sum
        ELSE live_away.rating_sum
      END AS away_rating_sum,
      CASE
        WHEN ms.status = 'completed'
          AND pre_home.player_count = cardinality(ms.home_ids)
          AND pre_away.player_count = cardinality(ms.away_ids)
          AND pre_home.player_count > 0
          AND pre_away.player_count > 0
        THEN pre_away.variance_sum
        ELSE live_away.variance_sum
      END AS away_variance_sum
    FROM match_sides ms
    LEFT JOIN LATERAL (
      SELECT
        count(*) AS player_count,
        sum(prev.rating) AS rating_sum,
        sum(prev.rating_deviation * prev.rating_deviation) AS variance_sum
      FROM unnest(ms.home_ids) AS id
      JOIN public.global_rating_history cur
        ON cur.match_id = ms.match_id
       AND cur.pool_player_id = id
      JOIN LATERAL (
        SELECT h.rating, h.rating_deviation
        FROM public.global_rating_history h
        WHERE h.pool_player_id = cur.pool_player_id
          AND h.sequence < cur.sequence
        ORDER BY h.sequence DESC
        LIMIT 1
      ) prev ON true
      WHERE ms.status = 'completed'
    ) pre_home ON true
    LEFT JOIN LATERAL (
      SELECT
        count(*) AS player_count,
        sum(prev.rating) AS rating_sum,
        sum(prev.rating_deviation * prev.rating_deviation) AS variance_sum
      FROM unnest(ms.away_ids) AS id
      JOIN public.global_rating_history cur
        ON cur.match_id = ms.match_id
       AND cur.pool_player_id = id
      JOIN LATERAL (
        SELECT h.rating, h.rating_deviation
        FROM public.global_rating_history h
        WHERE h.pool_player_id = cur.pool_player_id
          AND h.sequence < cur.sequence
        ORDER BY h.sequence DESC
        LIMIT 1
      ) prev ON true
      WHERE ms.status = 'completed'
    ) pre_away ON true
    LEFT JOIN LATERAL (
      SELECT
        count(*) AS player_count,
        sum(es.rating) AS rating_sum,
        sum(es.rating_deviation * es.rating_deviation) AS variance_sum
      FROM unnest(ms.home_ids) AS id
      JOIN effective_skills es ON es.pool_player_id = id
    ) live_home ON true
    LEFT JOIN LATERAL (
      SELECT
        count(*) AS player_count,
        sum(es.rating) AS rating_sum,
        sum(es.rating_deviation * es.rating_deviation) AS variance_sum
      FROM unnest(ms.away_ids) AS id
      JOIN effective_skills es ON es.pool_player_id = id
    ) live_away ON true
  )
  SELECT
    ss.match_id,
    least(
      1.0,
      greatest(
        0.0,
        public.duel_standard_normal_cdf(
          (ss.home_rating_sum - ss.away_rating_sum)
          / sqrt((ss.home_count + ss.away_count) * 62500.0 + ss.home_variance_sum + ss.away_variance_sum)
        )
      )
    ) AS home_win_probability
  FROM side_stats ss
  WHERE ss.home_count > 0
    AND ss.away_count > 0
  ORDER BY ss.match_id;
$$;

REVOKE ALL ON FUNCTION public.season_match_win_probabilities(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.season_match_win_probabilities(uuid) TO anon, authenticated;

-- Expose pre-match global TrueSkill win probabilities (for the winning side) of
-- completed matches in a league so balanced ranked RP matches Match Card odds
-- without granting non-admin clients access to global rating tables.
CREATE FUNCTION public.ranked_match_win_probabilities(p_league_id uuid)
RETURNS TABLE(match_id uuid, winner_win_probability double precision)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH completed_matches AS (
    SELECT
      m.id AS match_id,
      m.winner_team_id,
      m.home_team_id,
      m.away_team_id,
      CASE
        WHEN m.mixer_sequence_number IS NOT NULL OR m.duel_sequence_number IS NOT NULL
          THEN coalesce(m.home_pool_player_ids, '{}'::uuid[])
        WHEN m.home_pool_player_ids IS NOT NULL AND cardinality(m.home_pool_player_ids) > 0
          THEN m.home_pool_player_ids
        ELSE coalesce(
          (SELECT array_agg(p.pool_player_id) FROM public.players p WHERE p.team_id = m.home_team_id),
          '{}'::uuid[]
        )
      END AS home_ids,
      CASE
        WHEN m.mixer_sequence_number IS NOT NULL OR m.duel_sequence_number IS NOT NULL
          THEN coalesce(m.away_pool_player_ids, '{}'::uuid[])
        WHEN m.away_pool_player_ids IS NOT NULL AND cardinality(m.away_pool_player_ids) > 0
          THEN m.away_pool_player_ids
        ELSE coalesce(
          (SELECT array_agg(p.pool_player_id) FROM public.players p WHERE p.team_id = m.away_team_id),
          '{}'::uuid[]
        )
      END AS away_ids
    FROM public.seasons s
    JOIN public.matches m ON m.season_id = s.id
    WHERE s.league_id = p_league_id
      AND m.status = 'completed'
      AND m.winner_team_id IN (m.home_team_id, m.away_team_id)
  ),
  match_sides AS (
    SELECT
      cm.match_id,
      CASE WHEN cm.winner_team_id = cm.home_team_id THEN cm.home_ids ELSE cm.away_ids END AS winner_ids,
      CASE WHEN cm.winner_team_id = cm.home_team_id THEN cm.away_ids ELSE cm.home_ids END AS loser_ids
    FROM completed_matches cm
  ),
  side_stats AS (
    SELECT
      ms.match_id,
      cardinality(ms.winner_ids) AS expected_winner_count,
      cardinality(ms.loser_ids) AS expected_loser_count,
      winners.player_count AS winner_count,
      winners.rating_sum AS winner_rating_sum,
      winners.variance_sum AS winner_variance_sum,
      losers.player_count AS loser_count,
      losers.rating_sum AS loser_rating_sum,
      losers.variance_sum AS loser_variance_sum
    FROM match_sides ms
    LEFT JOIN LATERAL (
      SELECT
        count(*) AS player_count,
        sum(prev.rating) AS rating_sum,
        sum(prev.rating_deviation * prev.rating_deviation) AS variance_sum
      FROM unnest(ms.winner_ids) AS id
      JOIN public.global_rating_history cur
        ON cur.match_id = ms.match_id
       AND cur.pool_player_id = id
      JOIN LATERAL (
        SELECT h.rating, h.rating_deviation
        FROM public.global_rating_history h
        WHERE h.pool_player_id = cur.pool_player_id
          AND h.sequence < cur.sequence
        ORDER BY h.sequence DESC
        LIMIT 1
      ) prev ON true
    ) winners ON true
    LEFT JOIN LATERAL (
      SELECT
        count(*) AS player_count,
        sum(prev.rating) AS rating_sum,
        sum(prev.rating_deviation * prev.rating_deviation) AS variance_sum
      FROM unnest(ms.loser_ids) AS id
      JOIN public.global_rating_history cur
        ON cur.match_id = ms.match_id
       AND cur.pool_player_id = id
      JOIN LATERAL (
        SELECT h.rating, h.rating_deviation
        FROM public.global_rating_history h
        WHERE h.pool_player_id = cur.pool_player_id
          AND h.sequence < cur.sequence
        ORDER BY h.sequence DESC
        LIMIT 1
      ) prev ON true
    ) losers ON true
  )
  SELECT
    ss.match_id,
    least(
      1.0,
      greatest(
        0.0,
        public.duel_standard_normal_cdf(
          (ss.winner_rating_sum - ss.loser_rating_sum)
          / sqrt((ss.winner_count + ss.loser_count) * 62500.0 + ss.winner_variance_sum + ss.loser_variance_sum)
        )
      )
    ) AS winner_win_probability
  FROM side_stats ss
  WHERE ss.expected_winner_count > 0
    AND ss.expected_loser_count > 0
    AND ss.winner_count = ss.expected_winner_count
    AND ss.loser_count = ss.expected_loser_count
  ORDER BY ss.match_id;
$$;

REVOKE ALL ON FUNCTION public.ranked_match_win_probabilities(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ranked_match_win_probabilities(uuid) TO anon, authenticated;

-- Serialize ranked season closure against cross-league global rating updates
-- and reject stale previews when global_rating_state has advanced.
DROP FUNCTION public.manage_ranked_season(uuid, integer, bigint, jsonb);

CREATE FUNCTION public.manage_ranked_season(
  p_league uuid,
  p_number integer,
  p_revision bigint,
  p_final jsonb,
  p_global_revision bigint DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  latest public.ranked_seasons;
  v_global_revision bigint;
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
  SELECT revision INTO v_global_revision
  FROM public.global_rating_state
  WHERE singleton
  FOR SHARE;
  IF p_final IS NOT NULL AND p_global_revision IS NOT NULL AND v_global_revision IS DISTINCT FROM p_global_revision THEN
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

REVOKE ALL ON FUNCTION public.manage_ranked_season(uuid, integer, bigint, jsonb, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.manage_ranked_season(uuid, integer, bigint, jsonb, bigint) TO authenticated;
