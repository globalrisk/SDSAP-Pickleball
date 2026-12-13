-- Public aggregated betting tournament champion honor (consecutive completed tournaments
-- where a player achieved the highest positive net Pickle Point betting profit).
-- Never exposes private wallets or individual bet rows.

CREATE INDEX IF NOT EXISTS pickle_transactions_league_season_bet_idx
  ON public.pickle_transactions(league_id, season_id, pool_player_id)
  WHERE kind IN ('bet', 'reversal');

CREATE OR REPLACE FUNCTION public.pickle_betting_honors(p_league_id uuid)
RETURNS TABLE(
  player_id uuid,
  consecutive_count integer,
  latest_net_profit text,
  latest_season_id uuid,
  latest_season_name text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH completed_bet_seasons AS (
    SELECT
      s.id AS season_id,
      s.name AS season_name,
      s.starts_at,
      s.created_at
    FROM public.seasons s
    WHERE s.league_id = p_league_id
      AND (
        s.status = 'archived'
        OR NOT EXISTS (
          SELECT 1
          FROM public.matches m
          WHERE m.season_id = s.id
            AND m.status = 'scheduled'
        )
      )
      AND EXISTS (
        SELECT 1
        FROM public.pickle_transactions t
        WHERE t.league_id = p_league_id
          AND t.season_id = s.id
          AND t.kind IN ('bet', 'reversal')
      )
  ),
  season_profits AS (
    SELECT
      cbs.season_id,
      cbs.season_name,
      cbs.starts_at,
      cbs.created_at,
      t.pool_player_id AS player_id,
      sum(t.amount) AS net_profit,
      max(t.created_at) FILTER (WHERE t.amount > 0) AS last_win_at
    FROM completed_bet_seasons cbs
    JOIN public.pickle_transactions t
      ON t.league_id = p_league_id
     AND t.season_id = cbs.season_id
     AND t.kind IN ('bet', 'reversal')
    JOIN public.league_players lp
      ON lp.league_id = p_league_id
     AND lp.pool_player_id = t.pool_player_id
    GROUP BY cbs.season_id, cbs.season_name, cbs.starts_at, cbs.created_at, t.pool_player_id
    HAVING sum(t.amount) > 0
  ),
  ranked_per_season AS (
    SELECT
      sp.*,
      row_number() OVER (
        PARTITION BY sp.season_id
        ORDER BY
          sp.net_profit DESC,
          coalesce(w.balance, 0) DESC,
          sp.last_win_at DESC NULLS LAST,
          sp.player_id ASC
      ) AS rn
    FROM season_profits sp
    LEFT JOIN public.pickle_wallets w
      ON w.league_id = p_league_id
     AND w.pool_player_id = sp.player_id
  ),
  season_winners AS (
    SELECT
      rps.season_id,
      rps.season_name,
      rps.player_id,
      rps.net_profit,
      row_number() OVER (
        ORDER BY rps.starts_at DESC, rps.created_at DESC, rps.season_id DESC
      ) AS seq
    FROM ranked_per_season rps
    WHERE rps.rn = 1
  ),
  champion AS (
    SELECT * FROM season_winners WHERE seq = 1
  ),
  first_break AS (
    SELECT coalesce(min(sw.seq), 2147483647) AS break_seq
    FROM season_winners sw
    CROSS JOIN champion c
    WHERE sw.player_id <> c.player_id
  )
  SELECT
    c.player_id,
    (
      SELECT count(*)::integer
      FROM season_winners sw
      CROSS JOIN first_break fb
      WHERE sw.seq < fb.break_seq
    ) AS consecutive_count,
    c.net_profit::text AS latest_net_profit,
    c.season_id AS latest_season_id,
    c.season_name AS latest_season_name
  FROM champion c;
$$;

COMMENT ON FUNCTION public.pickle_betting_honors(uuid) IS
  'Public league betting champion honor: returns the player with the highest net Pickle Point betting profit in the most recent completed betting tournament and their consecutive tournament win streak.';

REVOKE ALL ON FUNCTION public.pickle_betting_honors(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pickle_betting_honors(uuid) TO anon, authenticated;
