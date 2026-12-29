-- Verify decoupled player creation: league Elo always starts at 1500 (rd 275)
-- while new players can carry an admin-seeded Global Elo (800..2500) without
-- leaking it through public player_pool columns or reseeding existing players.
BEGIN;

SET LOCAL ROLE authenticated;
SELECT set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"91000000-0000-4000-8000-000000000001","app_metadata":{"role":"admin"}}',
  true
);

DO $$
DECLARE
  v_legacy_league uuid := '11111111-1111-4111-8111-111111111111';
  v_new_league uuid := '91000000-0000-4000-8000-000000000010';
  v_new_season uuid := '91000000-0000-4000-8000-000000000011';
  v_created jsonb;
  v_league_ace uuid;
  v_shared_pro uuid;
  v_atomic_rookie uuid := '91000000-0000-4000-8000-000000000101';
  v_merge_src uuid;
  v_merge_dest uuid;
  v_spare uuid;
  v_rev_before bigint;
  v_rev_after bigint;
  v_bal_rating double precision;
  v_bal_rd double precision;
BEGIN
  -- 1. Creating a league player in a legacy (equal_ranked_start=false) league
  --    still starts league Elo at 1500 while seeding Global Elo at 1850.
  v_created := public.create_league_player(v_legacy_league, 'Legacy League Ace', 1850);
  v_league_ace := (v_created->>'id')::uuid;

  IF NOT EXISTS (
    SELECT 1 FROM public.player_pool
    WHERE id = v_league_ace AND rating = 1500 AND initial_rating = 1500 AND rating_deviation = 275
  ) THEN
    RAISE EXCEPTION 'player_pool leaked custom global seed or used wrong defaults';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.league_players
    WHERE league_id = v_legacy_league AND pool_player_id = v_league_ace
      AND rating = 1500 AND initial_rating = 1500 AND rating_deviation = 275 AND volatility = 0
  ) THEN
    RAISE EXCEPTION 'create_league_player did not start league Elo at 1500';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.rating_history
    WHERE league_id = v_legacy_league AND pool_player_id = v_league_ace
      AND match_id IS NULL AND rating = 1500 AND rating_deviation = 275
  ) THEN
    RAISE EXCEPTION 'create_league_player did not record 1500/275 initial league history';
  END IF;

  IF (SELECT initial_rating FROM public.global_rating_seeds WHERE pool_player_id = v_league_ace) IS DISTINCT FROM 1850 THEN
    RAISE EXCEPTION 'create_league_player did not record global seed 1850';
  END IF;

  SELECT rating, rating_deviation INTO STRICT v_bal_rating, v_bal_rd
  FROM public.balancing_players(v_legacy_league)
  WHERE pool_player_id = v_league_ace;
  IF v_bal_rating <> 1850 OR v_bal_rd <> 275 THEN
    RAISE EXCEPTION 'balancing_players returned % / % instead of 1850 / 275', v_bal_rating, v_bal_rd;
  END IF;

  -- 2. Creating a shared directory player with Global Elo 1725, then enrolling
  --    them in a legacy league (even passing 2100) still starts league Elo at 1500
  --    and preserves Global seed 1725.
  SELECT revision INTO STRICT v_rev_before FROM public.global_rating_state WHERE singleton;
  v_shared_pro := public.create_shared_player('Directory Pro', 1725);
  SELECT revision INTO STRICT v_rev_after FROM public.global_rating_state WHERE singleton;
  IF v_rev_after <= v_rev_before THEN
    RAISE EXCEPTION 'create_shared_player did not advance global revision';
  END IF;

  IF (SELECT initial_rating FROM public.global_rating_seeds WHERE pool_player_id = v_shared_pro) IS DISTINCT FROM 1725 THEN
    RAISE EXCEPTION 'create_shared_player did not record global seed 1725';
  END IF;

  PERFORM public.add_existing_player_to_league(v_legacy_league, v_shared_pro, 2100);
  IF NOT EXISTS (
    SELECT 1 FROM public.league_players
    WHERE league_id = v_legacy_league AND pool_player_id = v_shared_pro
      AND rating = 1500 AND initial_rating = 1500 AND rating_deviation = 275 AND volatility = 0
  ) THEN
    RAISE EXCEPTION 'add_existing_player_to_league did not force league Elo 1500';
  END IF;
  IF (SELECT initial_rating FROM public.global_rating_seeds WHERE pool_player_id = v_shared_pro) IS DISTINCT FROM 1725 THEN
    RAISE EXCEPTION 'add_existing_player_to_league overwrote existing global seed';
  END IF;

  -- 3. create_league_atomic seeds new players with global_initial_rating while
  --    starting both new and existing players at 1500 local Elo.
  PERFORM public.create_league_atomic(
    v_new_league,
    'decoupled-seed-league',
    'Decoupled Seed League',
    v_new_season,
    'Season 1',
    jsonb_build_array(
      jsonb_build_object('id', v_atomic_rookie, 'name', 'Atomic Rookie', 'is_new', true, 'initial_rating', 1500, 'global_initial_rating', 1920),
      jsonb_build_object('id', v_shared_pro, 'name', 'Directory Pro', 'is_new', false, 'initial_rating', 1500)
    ),
    '[]'::jsonb,
    '[]'::jsonb
  );

  IF NOT EXISTS (
    SELECT 1 FROM public.league_players
    WHERE league_id = v_new_league AND pool_player_id = v_atomic_rookie
      AND rating = 1500 AND initial_rating = 1500 AND rating_deviation = 275
  ) THEN
    RAISE EXCEPTION 'create_league_atomic did not start new player league Elo at 1500';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.player_pool
    WHERE id = v_atomic_rookie AND rating = 1500 AND initial_rating = 1500
  ) THEN
    RAISE EXCEPTION 'create_league_atomic leaked global seed onto player_pool';
  END IF;
  IF (SELECT initial_rating FROM public.global_rating_seeds WHERE pool_player_id = v_atomic_rookie) IS DISTINCT FROM 1920 THEN
    RAISE EXCEPTION 'create_league_atomic did not store global_initial_rating 1920';
  END IF;
  IF (SELECT initial_rating FROM public.global_rating_seeds WHERE pool_player_id = v_shared_pro) IS DISTINCT FROM 1725 THEN
    RAISE EXCEPTION 'create_league_atomic altered existing player global seed';
  END IF;

  -- 4. Directory merge preserves source global seed when destination has none;
  --    deleting an unused seeded player bumps global revision.
  v_merge_src := public.create_shared_player('Merge Source', 1880);
  INSERT INTO public.player_pool (name, status) VALUES ('Merge Dest', 'active') RETURNING id INTO v_merge_dest;
  PERFORM public.manage_directory_player(v_merge_src, 'Merge Source', 'merge', v_merge_dest, 'Merge Dest');
  IF (SELECT initial_rating FROM public.global_rating_seeds WHERE pool_player_id = v_merge_dest) IS DISTINCT FROM 1880 THEN
    RAISE EXCEPTION 'manage_directory_player merge did not preserve source global seed';
  END IF;

  v_spare := public.create_shared_player('Spare Seed', 1640);
  SELECT revision INTO STRICT v_rev_before FROM public.global_rating_state WHERE singleton;
  PERFORM public.manage_directory_player(v_spare, 'Spare Seed', 'delete');
  SELECT revision INTO STRICT v_rev_after FROM public.global_rating_state WHERE singleton;
  IF v_rev_after <= v_rev_before THEN
    RAISE EXCEPTION 'deleting seeded player did not advance global revision';
  END IF;

  -- 5. Reject out-of-range ratings.
  BEGIN
    PERFORM public.create_shared_player('Too Low', 799);
    RAISE EXCEPTION 'Accepted rating below 800';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'Starting rating must be between 800 and 2500%' THEN RAISE; END IF;
  END;

  BEGIN
    PERFORM public.create_league_player(v_new_league, 'Too High', 2501);
    RAISE EXCEPTION 'Accepted rating above 2500';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'Starting rating must be between 800 and 2500%' THEN RAISE; END IF;
  END;
END $$;

-- 6. Non-admin authenticated player cannot create players or write global seeds.
SELECT set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"91000000-0000-4000-8000-000000000002","app_metadata":{"role":"player"}}',
  true
);

DO $$
BEGIN
  BEGIN
    PERFORM public.create_shared_player('Unauthorized', 1800);
    RAISE EXCEPTION 'Non-admin created shared player';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    PERFORM public.create_league_player('11111111-1111-4111-8111-111111111111'::uuid, 'Unauthorized', 1800);
    RAISE EXCEPTION 'Non-admin created league player';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    PERFORM pickle_private.record_global_seed('91000000-0000-4000-8000-000000000101'::uuid, 2000);
    RAISE EXCEPTION 'Non-admin called record_global_seed';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

-- 7. Anonymous user cannot call creation RPCs and sees only 1500 on public player_pool.
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{}', true);

DO $$
BEGIN
  BEGIN
    PERFORM public.create_shared_player('Anon Player', 1800);
    RAISE EXCEPTION 'Anon created shared player';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    PERFORM public.create_league_player('11111111-1111-4111-8111-111111111111'::uuid, 'Anon Player', 1800);
    RAISE EXCEPTION 'Anon created league player';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  IF EXISTS (
    SELECT 1 FROM public.player_pool
    WHERE name IN ('Legacy League Ace', 'Directory Pro', 'Atomic Rookie')
      AND (rating <> 1500 OR initial_rating <> 1500)
  ) THEN
    RAISE EXCEPTION 'Anon observed custom global Elo on public player_pool';
  END IF;
END $$;

ROLLBACK;
