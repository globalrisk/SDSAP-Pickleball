-- Linked players can manage their own shared profile picture.
-- Keep privileged writes in pickle_private and scope Storage writes strictly to
-- each authenticated player's own `<pool_player_id>/avatar` object path.
ALTER TABLE public.player_pool
  ADD COLUMN IF NOT EXISTS avatar_url text
  CHECK (
    avatar_url IS NULL OR (
      char_length(avatar_url) <= 500
      AND avatar_url ~ '^https?://'
    )
  );

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'player-avatars', 'player-avatars', true, 2097152,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Player select own avatar" ON storage.objects;
DROP POLICY IF EXISTS "Player upload own avatar" ON storage.objects;
DROP POLICY IF EXISTS "Player update own avatar" ON storage.objects;
DROP POLICY IF EXISTS "Player delete own avatar" ON storage.objects;

CREATE POLICY "Player select own avatar"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'player-avatars'
  AND name = (select pickle_private.player_id())::text || '/avatar'
);

CREATE POLICY "Player upload own avatar"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'player-avatars'
  AND name = (select pickle_private.player_id())::text || '/avatar'
);

CREATE POLICY "Player update own avatar"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'player-avatars'
  AND name = (select pickle_private.player_id())::text || '/avatar'
)
WITH CHECK (
  bucket_id = 'player-avatars'
  AND name = (select pickle_private.player_id())::text || '/avatar'
);

CREATE POLICY "Player delete own avatar"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'player-avatars'
  AND name = (select pickle_private.player_id())::text || '/avatar'
);

CREATE OR REPLACE FUNCTION public.my_player_account()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_strip_nulls(jsonb_build_object(
    'playerId', p.id,
    'name', p.name,
    'avatarUrl', p.avatar_url
  ))
  FROM public.player_accounts a
  JOIN public.player_pool p ON p.id = a.pool_player_id
  WHERE a.user_id = (select auth.uid())
$$;

CREATE OR REPLACE FUNCTION pickle_private.rename_my_player(p_expected_player_id uuid, p_name text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  player_id uuid;
  player_name text := regexp_replace(p_name, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  player_avatar_url text;
BEGIN
  -- Serialize with administrator unlinking before reading the account link.
  player_id := pickle_private.lock_player_account();
  IF player_id IS NULL OR player_id IS DISTINCT FROM p_expected_player_id THEN
    RAISE EXCEPTION 'PLAYER_NAME_LINK: A matching linked player account is required' USING ERRCODE = '42501';
  END IF;
  IF player_name IS NULL OR char_length(player_name) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'PLAYER_NAME_INVALID: Use 1-120 characters' USING ERRCODE = '22023';
  END IF;

  UPDATE public.player_pool
  SET name = player_name
  WHERE id = player_id
  RETURNING avatar_url INTO player_avatar_url;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PLAYER_NAME_LINK: Linked player no longer exists' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_strip_nulls(jsonb_build_object(
    'playerId', player_id,
    'name', player_name,
    'avatarUrl', player_avatar_url
  ));
END;
$$;

CREATE FUNCTION pickle_private.set_my_player_avatar(p_expected_player_id uuid, p_avatar_url text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  player_id uuid;
  player_name text;
  cleaned_url text := NULL;
  expected_path text;
BEGIN
  -- Serialize with administrator unlinking before reading the account link.
  player_id := pickle_private.lock_player_account();
  IF player_id IS NULL OR player_id IS DISTINCT FROM p_expected_player_id THEN
    RAISE EXCEPTION 'PLAYER_AVATAR_LINK: A matching linked player account is required' USING ERRCODE = '42501';
  END IF;

  IF p_avatar_url IS NOT NULL THEN
    cleaned_url := btrim(p_avatar_url);
    expected_path := '/storage/v1/object/public/player-avatars/' || player_id::text || '/avatar';
    IF cleaned_url = ''
      OR char_length(cleaned_url) > 500
      OR cleaned_url !~ ('^https?://[A-Za-z0-9.-]+(:[0-9]+)?' || expected_path || '(\?v=[0-9]+)?$')
    THEN
      RAISE EXCEPTION 'PLAYER_AVATAR_INVALID: Avatar URL must reference this player''s uploaded image' USING ERRCODE = '22023';
    END IF;
  END IF;

  UPDATE public.player_pool
  SET avatar_url = cleaned_url
  WHERE id = player_id
  RETURNING name INTO player_name;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PLAYER_AVATAR_LINK: Linked player no longer exists' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_strip_nulls(jsonb_build_object(
    'playerId', player_id,
    'name', player_name,
    'avatarUrl', cleaned_url
  ));
END;
$$;
REVOKE ALL ON FUNCTION pickle_private.set_my_player_avatar(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION pickle_private.set_my_player_avatar(uuid, text) TO authenticated;

CREATE FUNCTION public.set_my_player_avatar(p_expected_player_id uuid, p_avatar_url text)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$ SELECT pickle_private.set_my_player_avatar(p_expected_player_id, p_avatar_url) $$;
REVOKE ALL ON FUNCTION public.set_my_player_avatar(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_my_player_avatar(uuid, text) TO authenticated;
