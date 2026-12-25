-- Integration checks for global admin-granted holiday themes and player theme preferences.
begin;

insert into auth.users (id, email, raw_app_meta_data) values
  ('80000000-0000-4000-8000-000000000001', 'theme-admin@example.test', '{"role":"admin"}'),
  ('80000000-0000-4000-8000-000000000002', 'theme-player-a@example.test', '{"role":"player"}'),
  ('80000000-0000-4000-8000-000000000003', 'theme-player-b@example.test', '{"role":"player"}'),
  ('80000000-0000-4000-8000-000000000004', 'theme-unlinked@example.test', '{"role":"player"}');

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"80000000-0000-4000-8000-000000000001","app_metadata":{"role":"admin"},"role":"authenticated"}',
  true
);

insert into public.player_pool (id, name, status) values
  ('81000000-0000-4000-8000-000000000001', 'Theme Alice', 'active'),
  ('81000000-0000-4000-8000-000000000002', 'Theme Bob', 'active'),
  ('81000000-0000-4000-8000-000000000003', 'Theme Archived', 'archived');

select public.link_player_account('81000000-0000-4000-8000-000000000001'::uuid, 'theme-player-a@example.test');
select public.link_player_account('81000000-0000-4000-8000-000000000002'::uuid, 'theme-player-b@example.test');

do $$
declare
  inserted_count integer;
  revoked_count integer;
  rows jsonb;
begin
  -- Invalid theme key rejected.
  begin
    perform public.grant_player_holiday_theme('Bad Theme!', ARRAY['81000000-0000-4000-8000-000000000001'::uuid]);
    raise exception 'Invalid theme key should fail';
  exception when invalid_parameter_value then null;
  end;

  -- Admin grants christmas to Alice + Archived (archived should be skipped).
  inserted_count := public.grant_player_holiday_theme(
    'christmas',
    ARRAY[
      '81000000-0000-4000-8000-000000000001'::uuid,
      '81000000-0000-4000-8000-000000000003'::uuid
    ]
  );
  if inserted_count <> 1 then
    raise exception 'Expected 1 grant inserted (skipping archived), got %', inserted_count;
  end if;

  -- Re-granting is idempotent.
  inserted_count := public.grant_player_holiday_theme(
    'christmas',
    ARRAY['81000000-0000-4000-8000-000000000001'::uuid]
  );
  if inserted_count <> 0 then
    raise exception 'Expected 0 duplicate grants inserted, got %', inserted_count;
  end if;

  -- Admin grants tet to Alice as well.
  inserted_count := public.grant_player_holiday_theme(
    'tet',
    ARRAY['81000000-0000-4000-8000-000000000001'::uuid]
  );
  if inserted_count <> 1 then
    raise exception 'Expected 1 tet grant, got %', inserted_count;
  end if;

  rows := public.list_player_holiday_theme_grants();
  if jsonb_array_length(rows) < 2 then
    raise exception 'Expected non-archived players in list_player_holiday_theme_grants: %', rows;
  end if;

  -- Grant christmas to Bob too, then revoke just Bob later.
  inserted_count := public.grant_player_holiday_theme(
    'christmas',
    ARRAY['81000000-0000-4000-8000-000000000002'::uuid]
  );
  if inserted_count <> 1 then
    raise exception 'Expected 1 grant for Bob, got %', inserted_count;
  end if;
end;
$$;

-- Switch to Player Alice: verify she sees grants, can choose christmas, cannot choose ungranted theme.
select set_config(
  'request.jwt.claims',
  '{"sub":"80000000-0000-4000-8000-000000000002","app_metadata":{"role":"player"},"role":"authenticated"}',
  true
);

do $$
declare
  state jsonb;
begin
  state := public.get_my_holiday_theme_state();
  if state->>'playerId' <> '81000000-0000-4000-8000-000000000001'
    or state->'grantedThemes' <> '["christmas","tet"]'::jsonb
    or state->>'activeTheme' is not null
    or (state->>'reducedEffects')::boolean <> false
  then
    raise exception 'Initial Alice theme state mismatch: %', state;
  end if;

  -- Select granted theme + reduced effects.
  state := public.set_my_holiday_theme('christmas', true);
  if state->>'activeTheme' <> 'christmas' or (state->>'reducedEffects')::boolean <> true then
    raise exception 'Alice could not activate granted christmas theme: %', state;
  end if;

  -- Updating theme with NULL reducedEffects preserves reducedEffects=true.
  state := public.set_my_holiday_theme('tet', null);
  if state->>'activeTheme' <> 'tet' or (state->>'reducedEffects')::boolean <> true then
    raise exception 'Switching to tet did not preserve reducedEffects: %', state;
  end if;

  -- Switch back to christmas.
  state := public.set_my_holiday_theme('christmas', false);
  if state->>'activeTheme' <> 'christmas' or (state->>'reducedEffects')::boolean <> false then
    raise exception 'Switching back to christmas failed: %', state;
  end if;

  -- Reject ungranted theme.
  begin
    perform public.set_my_holiday_theme('halloween', false);
    raise exception 'Selecting ungranted theme should fail';
  exception when insufficient_privilege then null;
  end;

  -- Non-admin cannot list/grant/revoke.
  begin
    perform public.list_player_holiday_theme_grants();
    raise exception 'Non-admin list_player_holiday_theme_grants should fail';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.grant_player_holiday_theme('halloween', ARRAY['81000000-0000-4000-8000-000000000001'::uuid]);
    raise exception 'Non-admin grant_player_holiday_theme should fail';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.revoke_player_holiday_theme('christmas', ARRAY['81000000-0000-4000-8000-000000000002'::uuid]);
    raise exception 'Non-admin revoke_player_holiday_theme should fail';
  exception when insufficient_privilege then null;
  end;

  -- Direct table access is denied.
  begin
    perform 1 from public.player_holiday_theme_grants;
    raise exception 'Direct select on player_holiday_theme_grants should fail';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.player_holiday_theme_preferences (pool_player_id, active_theme_key)
    values ('81000000-0000-4000-8000-000000000001'::uuid, 'halloween');
    raise exception 'Direct insert on player_holiday_theme_preferences should fail';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- Switch to Bob: activate christmas, then revert to default (null).
select set_config(
  'request.jwt.claims',
  '{"sub":"80000000-0000-4000-8000-000000000003","app_metadata":{"role":"player"},"role":"authenticated"}',
  true
);

do $$
declare
  state jsonb;
begin
  state := public.set_my_holiday_theme('christmas', false);
  if state->>'activeTheme' <> 'christmas' then
    raise exception 'Bob could not activate christmas: %', state;
  end if;

  state := public.set_my_holiday_theme(null, false);
  if state->>'activeTheme' is not null then
    raise exception 'Bob could not reset to default theme: %', state;
  end if;

  -- Reactivate christmas so we can test bulk revoke clearing it.
  perform public.set_my_holiday_theme('christmas', false);
end;
$$;

-- Unlinked user gets empty state on read and cannot write preferences.
select set_config(
  'request.jwt.claims',
  '{"sub":"80000000-0000-4000-8000-000000000004","app_metadata":{"role":"player"},"role":"authenticated"}',
  true
);

do $$
declare
  state jsonb;
begin
  state := public.get_my_holiday_theme_state();
  if state->>'playerId' is not null or state->'grantedThemes' <> '[]'::jsonb then
    raise exception 'Unlinked user state mismatch: %', state;
  end if;

  begin
    perform public.set_my_holiday_theme(null, false);
    raise exception 'Unlinked user set_my_holiday_theme should fail';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- Admin revokes christmas for everyone (p_player_ids = NULL) -> clears active theme for both Alice & Bob.
select set_config(
  'request.jwt.claims',
  '{"sub":"80000000-0000-4000-8000-000000000001","app_metadata":{"role":"admin"},"role":"authenticated"}',
  true
);

do $$
declare
  revoked_count integer;
begin
  revoked_count := public.revoke_player_holiday_theme('christmas', null);
  if revoked_count <> 2 then
    raise exception 'Expected 2 revoked christmas grants, got %', revoked_count;
  end if;
end;
$$;

-- Verify Alice no longer has christmas active, still keeps tet grant, and cannot re-select christmas.
select set_config(
  'request.jwt.claims',
  '{"sub":"80000000-0000-4000-8000-000000000002","app_metadata":{"role":"player"},"role":"authenticated"}',
  true
);

do $$
declare
  state jsonb;
begin
  state := public.get_my_holiday_theme_state();
  if state->>'activeTheme' is not null or state->'grantedThemes' <> '["tet"]'::jsonb then
    raise exception 'Alice state after christmas revoke mismatch: %', state;
  end if;

  begin
    perform public.set_my_holiday_theme('christmas', false);
    raise exception 'Revoked christmas theme should not be selectable';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- Anonymous callers cannot execute any holiday theme RPC.
set local role anon;
select set_config('request.jwt.claims', '{}', true);

do $$
begin
  begin
    perform public.get_my_holiday_theme_state();
    raise exception 'Anonymous get_my_holiday_theme_state should fail';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.set_my_holiday_theme(null, false);
    raise exception 'Anonymous set_my_holiday_theme should fail';
  exception when insufficient_privilege then null;
  end;
end;
$$;

rollback;
