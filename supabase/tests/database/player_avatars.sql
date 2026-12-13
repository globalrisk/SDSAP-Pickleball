-- Integration checks for linked player self-service profile pictures and Storage RLS.
begin;

insert into auth.users (id, email, raw_app_meta_data) values
  ('70000000-0000-4000-8000-000000000001', 'avatar-admin@example.test', '{"role":"admin"}'),
  ('70000000-0000-4000-8000-000000000002', 'avatar-owner@example.test', '{"role":"player"}'),
  ('70000000-0000-4000-8000-000000000003', 'avatar-other@example.test', '{"role":"player"}'),
  ('70000000-0000-4000-8000-000000000004', 'avatar-unlinked@example.test', '{"role":"player"}');

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"70000000-0000-4000-8000-000000000001","app_metadata":{"role":"admin"},"role":"authenticated"}',
  true
);

insert into public.player_pool (id, name, status) values
  ('71000000-0000-4000-8000-000000000001', 'Avatar Owner', 'active'),
  ('71000000-0000-4000-8000-000000000002', 'Avatar Other', 'active');

select public.link_player_account('71000000-0000-4000-8000-000000000001'::uuid, 'avatar-owner@example.test');
select public.link_player_account('71000000-0000-4000-8000-000000000002'::uuid, 'avatar-other@example.test');

-- Switch to the linked owner account and set, rename, and remove their avatar.
select set_config(
  'request.jwt.claims',
  '{"sub":"70000000-0000-4000-8000-000000000002","app_metadata":{"role":"player"},"role":"authenticated"}',
  true
);

do $$
declare
  valid_url text := 'https://example.supabase.co/storage/v1/object/public/player-avatars/71000000-0000-4000-8000-000000000001/avatar?v=1734100000000';
  account jsonb;
begin
  account := public.my_player_account();
  if account <> jsonb_build_object('playerId', '71000000-0000-4000-8000-000000000001', 'name', 'Avatar Owner') then
    raise exception 'Initial my_player_account mismatch: %', account;
  end if;

  account := public.set_my_player_avatar('71000000-0000-4000-8000-000000000001'::uuid, valid_url);
  if account->>'avatarUrl' <> valid_url then
    raise exception 'set_my_player_avatar did not return avatarUrl: %', account;
  end if;

  if (public.my_player_account()->>'avatarUrl') <> valid_url then
    raise exception 'my_player_account did not reflect updated avatarUrl';
  end if;

  -- Renaming preserves avatarUrl in the returned account payload.
  account := public.rename_my_player('71000000-0000-4000-8000-000000000001'::uuid, 'Avatar Owner II');
  if account->>'name' <> 'Avatar Owner II' or account->>'avatarUrl' <> valid_url then
    raise exception 'rename_my_player did not preserve avatarUrl: %', account;
  end if;

  -- Reject another player's expected id.
  begin
    perform public.set_my_player_avatar('71000000-0000-4000-8000-000000000002'::uuid, valid_url);
    raise exception 'Updating another player expected id should fail';
  exception when insufficient_privilege then null;
  end;

  -- Reject another player's storage path or arbitrary URLs.
  begin
    perform public.set_my_player_avatar(
      '71000000-0000-4000-8000-000000000001'::uuid,
      'https://example.supabase.co/storage/v1/object/public/player-avatars/71000000-0000-4000-8000-000000000002/avatar'
    );
    raise exception 'Cross-player avatar URL should fail';
  exception when invalid_parameter_value then null;
  end;

  begin
    perform public.set_my_player_avatar('71000000-0000-4000-8000-000000000001'::uuid, 'javascript:alert(1)');
    raise exception 'Non-HTTP avatar URL should fail';
  exception when invalid_parameter_value then null;
  end;

  begin
    perform public.set_my_player_avatar('71000000-0000-4000-8000-000000000001'::uuid, '   ');
    raise exception 'Blank avatar URL should fail';
  exception when invalid_parameter_value then null;
  end;

  -- Clearing with NULL succeeds and omits avatarUrl.
  account := public.set_my_player_avatar('71000000-0000-4000-8000-000000000001'::uuid, null);
  if account ? 'avatarUrl' then
    raise exception 'Clearing avatar did not remove avatarUrl: %', account;
  end if;

  -- Direct table writes remain forbidden for non-admin players.
  update public.player_pool set avatar_url = valid_url where id = '71000000-0000-4000-8000-000000000001'::uuid;
  if found then
    raise exception 'Direct player_pool avatar_url update should be blocked by RLS';
  end if;
end;
$$;

-- Unlinked authenticated users cannot set an avatar.
select set_config(
  'request.jwt.claims',
  '{"sub":"70000000-0000-4000-8000-000000000004","app_metadata":{"role":"player"},"role":"authenticated"}',
  true
);

do $$
begin
  begin
    perform public.set_my_player_avatar(
      '71000000-0000-4000-8000-000000000001'::uuid,
      'https://example.supabase.co/storage/v1/object/public/player-avatars/71000000-0000-4000-8000-000000000001/avatar'
    );
    raise exception 'Unlinked user avatar update should fail';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- Anonymous callers cannot execute the RPC at all.
set local role anon;
select set_config('request.jwt.claims', '{}', true);

do $$
begin
  begin
    perform public.set_my_player_avatar('71000000-0000-4000-8000-000000000001'::uuid, null);
    raise exception 'Anonymous avatar update should fail';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- Verify Storage RLS policies scope objects strictly to the caller's own player_id/avatar path.
reset role;
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant select, insert, update, delete on storage.objects to authenticated;

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"70000000-0000-4000-8000-000000000002","app_metadata":{"role":"player"},"role":"authenticated"}',
  true
);

do $$
begin
  insert into storage.objects (id, bucket_id, name)
  values (
    '72000000-0000-4000-8000-000000000001'::uuid,
    'player-avatars',
    '71000000-0000-4000-8000-000000000001/avatar'
  );

  update storage.objects
  set name = '71000000-0000-4000-8000-000000000001/avatar'
  where id = '72000000-0000-4000-8000-000000000001'::uuid;
  if not found then
    raise exception 'Owner could not update own avatar object';
  end if;

  begin
    insert into storage.objects (id, bucket_id, name)
    values (
      '72000000-0000-4000-8000-000000000002'::uuid,
      'player-avatars',
      '71000000-0000-4000-8000-000000000002/avatar'
    );
    raise exception 'Player should not be allowed to upload another player''s avatar object';
  exception when insufficient_privilege then null;
  end;

  delete from storage.objects where id = '72000000-0000-4000-8000-000000000001'::uuid;
  if not found then
    raise exception 'Owner could not delete own avatar object';
  end if;
end;
$$;

rollback;
