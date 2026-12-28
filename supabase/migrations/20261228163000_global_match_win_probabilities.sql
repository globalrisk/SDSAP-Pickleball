-- Expose only per-match win probabilities computed from global TrueSkill without
-- granting non-admin clients read access to global_skills or global_rating_seeds.
CREATE FUNCTION public.season_match_win_probabilities(p_season_id uuid)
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
      home.player_count AS home_count,
      home.rating_sum AS home_rating_sum,
      home.variance_sum AS home_variance_sum,
      away.player_count AS away_count,
      away.rating_sum AS away_rating_sum,
      away.variance_sum AS away_variance_sum
    FROM match_sides ms
    LEFT JOIN LATERAL (
      SELECT
        count(*) AS player_count,
        sum(es.rating) AS rating_sum,
        sum(es.rating_deviation * es.rating_deviation) AS variance_sum
      FROM unnest(ms.home_ids) AS id
      JOIN effective_skills es ON es.pool_player_id = id
    ) home ON true
    LEFT JOIN LATERAL (
      SELECT
        count(*) AS player_count,
        sum(es.rating) AS rating_sum,
        sum(es.rating_deviation * es.rating_deviation) AS variance_sum
      FROM unnest(ms.away_ids) AS id
      JOIN effective_skills es ON es.pool_player_id = id
    ) away ON true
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
