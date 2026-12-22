ALTER TABLE public.pickle_transactions
  DROP CONSTRAINT pickle_transactions_source_check,
  ADD CONSTRAINT pickle_transactions_source_check CHECK (
    (kind = 'payout' AND season_id IS NULL AND bet_id IS NULL AND settlement_id IS NULL
      AND reverses_id IS NULL AND amount < 0 AND payout_admin_id IS NOT NULL
      AND payout_request_id IS NOT NULL AND payout_balance_after IS NOT NULL AND payout_balance_after >= 0
      AND (payout_reason IS NULL OR char_length(payout_reason) BETWEEN 1 AND 240))
    OR (kind = 'payout_reversal' AND season_id IS NULL AND bet_id IS NULL AND settlement_id IS NULL
      AND reverses_id IS NOT NULL AND amount > 0 AND payout_admin_id IS NOT NULL
      AND payout_request_id IS NOT NULL AND payout_balance_after IS NOT NULL
      AND (payout_reason IS NULL OR char_length(payout_reason) BETWEEN 1 AND 240))
    OR (season_id IS NOT NULL AND payout_admin_id IS NULL AND payout_request_id IS NULL
      AND payout_reason IS NULL AND payout_balance_after IS NULL AND (
        (kind = 'prize' AND bet_id IS NULL AND settlement_id IS NULL AND reverses_id IS NULL)
        OR (kind = 'bet' AND bet_id IS NOT NULL AND settlement_id IS NOT NULL AND reverses_id IS NULL)
        OR (kind = 'reversal' AND bet_id IS NOT NULL AND settlement_id IS NOT NULL AND reverses_id IS NOT NULL)))
  );

CREATE UNIQUE INDEX pickle_transactions_payout_reversal_request
  ON public.pickle_transactions(payout_admin_id, payout_request_id)
  WHERE kind = 'payout_reversal';

CREATE INDEX pickle_transactions_league_payout_idx
  ON public.pickle_transactions(league_id, created_at DESC, id DESC)
  WHERE kind = 'payout';

CREATE FUNCTION public.pickle_payout_history(
  p_league_id uuid,
  p_player_id uuid DEFAULT NULL,
  p_status text DEFAULT 'all',
  p_limit integer DEFAULT 25,
  p_before_created_at timestamptz DEFAULT NULL,
  p_before_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_status text := lower(coalesce(nullif(btrim(p_status), ''), 'all'));
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_net_paid_out numeric := 0;
  v_active_count bigint := 0;
  v_undone_count bigint := 0;
  v_items jsonb := '[]'::jsonb;
  v_has_more boolean := false;
  v_next_cursor jsonb := NULL;
BEGIN
  PERFORM pickle_private.require_admin();

  IF v_status NOT IN ('all', 'active', 'undone') THEN
    RAISE EXCEPTION 'PAYOUT_FILTER: Invalid payout status filter';
  END IF;
  IF (p_before_created_at IS NULL) <> (p_before_id IS NULL) THEN
    RAISE EXCEPTION 'PAYOUT_FILTER: Pagination cursor is incomplete';
  END IF;

  IF p_league_id IS NULL THEN
    RETURN jsonb_build_object(
      'summary', jsonb_build_object('netPaidOut', '0', 'activeCount', 0, 'undoneCount', 0),
      'items', '[]'::jsonb,
      'hasMore', false,
      'nextCursor', NULL
    );
  END IF;

  SELECT
    coalesce(sum(CASE WHEN rev.id IS NULL THEN -t.amount ELSE 0 END), 0),
    count(*) FILTER (WHERE rev.id IS NULL),
    count(*) FILTER (WHERE rev.id IS NOT NULL)
  INTO v_net_paid_out, v_active_count, v_undone_count
  FROM public.pickle_transactions t
  LEFT JOIN public.pickle_transactions rev
    ON rev.reverses_id = t.id AND rev.kind = 'payout_reversal'
  WHERE t.league_id = p_league_id
    AND t.kind = 'payout'
    AND (p_player_id IS NULL OR t.pool_player_id = p_player_id);

  WITH filtered AS (
    SELECT
      t.id,
      t.pool_player_id,
      pp.name AS player_name,
      coalesce(lp.status, 'inactive') AS player_status,
      (-t.amount) AS payout_amount,
      (t.payout_balance_after - t.amount) AS balance_before,
      t.payout_balance_after AS balance_after,
      t.payout_reason,
      t.payout_admin_id,
      coalesce(au.username, pp_admin.name, nullif(split_part(u.email, '@', 1), ''), 'Admin') AS admin_name,
      t.created_at,
      rev.id AS reversal_id,
      rev.payout_reason AS reversal_reason,
      rev.payout_admin_id AS reversal_admin_id,
      CASE
        WHEN rev.id IS NULL THEN NULL
        ELSE coalesce(rau.username, pp_radmin.name, nullif(split_part(ru.email, '@', 1), ''), 'Admin')
      END AS reversal_admin_name,
      rev.payout_balance_after AS reversal_balance_after,
      rev.created_at AS reversal_created_at
    FROM public.pickle_transactions t
    JOIN public.player_pool pp ON pp.id = t.pool_player_id
    LEFT JOIN public.league_players lp
      ON lp.league_id = t.league_id AND lp.pool_player_id = t.pool_player_id
    LEFT JOIN public.admin_usernames au ON au.user_id = t.payout_admin_id
    LEFT JOIN public.player_accounts pa ON pa.user_id = t.payout_admin_id
    LEFT JOIN public.player_pool pp_admin ON pp_admin.id = pa.pool_player_id
    LEFT JOIN auth.users u ON u.id = t.payout_admin_id
    LEFT JOIN public.pickle_transactions rev
      ON rev.reverses_id = t.id AND rev.kind = 'payout_reversal'
    LEFT JOIN public.admin_usernames rau ON rau.user_id = rev.payout_admin_id
    LEFT JOIN public.player_accounts rpa ON rpa.user_id = rev.payout_admin_id
    LEFT JOIN public.player_pool pp_radmin ON pp_radmin.id = rpa.pool_player_id
    LEFT JOIN auth.users ru ON ru.id = rev.payout_admin_id
    WHERE t.league_id = p_league_id
      AND t.kind = 'payout'
      AND (p_player_id IS NULL OR t.pool_player_id = p_player_id)
      AND (
        v_status = 'all'
        OR (v_status = 'active' AND rev.id IS NULL)
        OR (v_status = 'undone' AND rev.id IS NOT NULL)
      )
      AND (
        p_before_created_at IS NULL
        OR (t.created_at, t.id) < (p_before_created_at, p_before_id)
      )
    ORDER BY t.created_at DESC, t.id DESC
    LIMIT v_limit + 1
  ),
  numbered AS (
    SELECT *, row_number() OVER (ORDER BY created_at DESC, id DESC) AS rn
    FROM filtered
  )
  SELECT
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', n.id,
          'playerId', n.pool_player_id,
          'playerName', n.player_name,
          'playerStatus', n.player_status,
          'amount', n.payout_amount::text,
          'balanceBefore', n.balance_before::text,
          'balanceAfter', n.balance_after::text,
          'reason', n.payout_reason,
          'adminId', n.payout_admin_id,
          'adminName', n.admin_name,
          'createdAt', n.created_at,
          'reversal', CASE
            WHEN n.reversal_id IS NULL THEN NULL
            ELSE jsonb_build_object(
              'id', n.reversal_id,
              'reason', n.reversal_reason,
              'adminId', n.reversal_admin_id,
              'adminName', n.reversal_admin_name,
              'balanceAfter', n.reversal_balance_after::text,
              'createdAt', n.reversal_created_at
            )
          END
        )
        ORDER BY n.created_at DESC, n.id DESC
      ) FILTER (WHERE n.rn <= v_limit),
      '[]'::jsonb
    ),
    coalesce(bool_or(n.rn > v_limit), false),
    (
      SELECT jsonb_build_object('createdAt', c.created_at, 'id', c.id)
      FROM numbered c
      WHERE c.rn = v_limit
    )
  INTO v_items, v_has_more, v_next_cursor
  FROM numbered n;

  IF NOT v_has_more THEN
    v_next_cursor := NULL;
  END IF;

  RETURN jsonb_build_object(
    'summary', jsonb_build_object(
      'netPaidOut', v_net_paid_out::text,
      'activeCount', v_active_count,
      'undoneCount', v_undone_count
    ),
    'items', v_items,
    'hasMore', v_has_more,
    'nextCursor', v_next_cursor
  );
END $$;

CREATE FUNCTION public.undo_pickle_payout(
  p_league_id uuid,
  p_payout_id uuid,
  p_reason text,
  p_request_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  administrator uuid := auth.uid();
  reason text := nullif(btrim(p_reason, E' \n\r\t'), '');
  target public.pickle_transactions;
  receipt public.pickle_transactions;
  wallet_balance numeric;
  refund_amount numeric;
BEGIN
  PERFORM pickle_private.require_admin();

  IF char_length(reason) > 240 THEN
    RAISE EXCEPTION 'PAYOUT_REASON: Reason is too long';
  END IF;
  IF p_request_id IS NULL THEN
    RAISE EXCEPTION 'PAYOUT_REQUEST: A request identifier is required';
  END IF;
  IF p_payout_id IS NULL THEN
    RAISE EXCEPTION 'PAYOUT_NOT_FOUND: Payout not found';
  END IF;

  -- Serialize retries before locking the league and wallet.
  PERFORM pg_advisory_xact_lock(
    hashtextextended('pickle_payout_undo:' || administrator::text || ':' || p_request_id::text, 0)
  );

  SELECT * INTO receipt
  FROM public.pickle_transactions
  WHERE kind = 'payout_reversal'
    AND payout_admin_id = administrator
    AND payout_request_id = p_request_id;

  IF FOUND THEN
    IF (receipt.league_id, receipt.reverses_id, receipt.payout_reason)
       IS DISTINCT FROM (p_league_id, p_payout_id, reason) THEN
      RAISE EXCEPTION 'PAYOUT_REQUEST: Request was used for a different payout';
    END IF;
  ELSE
    IF p_league_id IS NULL THEN
      RAISE EXCEPTION 'PAYOUT_NOT_FOUND: Payout not found';
    END IF;

    -- Use the same lock order as bet creation, acceptance, settlement, and payouts.
    PERFORM pg_advisory_xact_lock(
      hashtextextended('league_replace_ratings:' || p_league_id::text, 0)
    );

    SELECT * INTO target
    FROM public.pickle_transactions
    WHERE id = p_payout_id
      AND league_id = p_league_id
      AND kind = 'payout'
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'PAYOUT_NOT_FOUND: Payout not found';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.pickle_transactions WHERE reverses_id = target.id
    ) THEN
      RAISE EXCEPTION 'PAYOUT_REVERSED: This payout has already been undone';
    END IF;

    PERFORM pickle_private.lock_wallets(p_league_id, ARRAY[target.pool_player_id]);

    SELECT balance INTO wallet_balance
    FROM public.pickle_wallets
    WHERE league_id = p_league_id AND pool_player_id = target.pool_player_id;
    wallet_balance := coalesce(wallet_balance, 0);
    refund_amount := -target.amount;

    INSERT INTO public.pickle_transactions(
      league_id, pool_player_id, kind, amount, reverses_id,
      payout_admin_id, payout_request_id, payout_reason, payout_balance_after
    )
    VALUES (
      p_league_id, target.pool_player_id, 'payout_reversal', refund_amount, target.id,
      administrator, p_request_id, reason, wallet_balance + refund_amount
    )
    RETURNING * INTO receipt;
  END IF;

  RETURN jsonb_build_object(
    'id', receipt.id,
    'payoutId', receipt.reverses_id,
    'playerId', receipt.pool_player_id,
    'amount', receipt.amount::text,
    'balanceAfter', receipt.payout_balance_after::text,
    'reason', receipt.payout_reason,
    'createdAt', receipt.created_at
  );
END $$;

REVOKE ALL ON FUNCTION
  public.pickle_payout_history(uuid, uuid, text, integer, timestamptz, uuid),
  public.undo_pickle_payout(uuid, uuid, text, uuid)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.pickle_payout_history(uuid, uuid, text, integer, timestamptz, uuid),
  public.undo_pickle_payout(uuid, uuid, text, uuid)
  TO authenticated;
