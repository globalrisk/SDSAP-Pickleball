-- Keep the original RP rules on every existing ranked season. The admin
-- season-opening RPC uses the new default when it inserts a season.
ALTER TABLE public.ranked_seasons
  ADD COLUMN scoring_version text NOT NULL DEFAULT 'legacy'
  CHECK (scoring_version IN ('legacy', 'convergence'));

ALTER TABLE public.ranked_seasons
  ALTER COLUMN scoring_version SET DEFAULT 'convergence';
