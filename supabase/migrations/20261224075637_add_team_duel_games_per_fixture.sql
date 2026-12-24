-- Keep the fixture-order guard synchronized with the league setting.
SET LOCAL lock_timeout = '5s';
ALTER TABLE public.leagues
  ADD COLUMN team_duel_games_per_fixture smallint
  GENERATED ALWAYS AS (duel_games_per_fixture) STORED;
