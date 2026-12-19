-- Harden runtime tenant resolution and keep private audit writes off PostgREST.
create or replace function public.consume_provider_test_slot(
  p_actor_id uuid,
  p_provider_id text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid;
  v_tenant_count integer;
  v_attempts integer;
begin
  if p_actor_id is null or p_provider_id is null then
    raise exception 'Invalid test request' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = p_actor_id and p.role = 'owner' and p.is_active = true
  ) then
    raise exception 'Owner authorization required' using errcode = '42501';
  end if;

  select count(*), (array_agg(tm.tenant_id))[1]
    into v_tenant_count, v_tenant
  from private.tenant_memberships tm
  join private.tenants t on t.id = tm.tenant_id and t.status = 'active'
  where tm.user_id = p_actor_id and tm.role = 'owner' and tm.is_active = true;

  if v_tenant_count <> 1 then
    raise exception 'A single active tenant context is required' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.tenant_provider_connections pc
    where pc.tenant_id = v_tenant
      and pc.provider_id = p_provider_id
      and pc.has_credentials = true
  ) then
    raise exception 'Provider credentials are not configured' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_actor_id::text || ':' || p_provider_id, 0));

  select count(*) into v_attempts
  from private.provider_test_attempts a
  where a.actor_id = p_actor_id
    and a.provider_id = p_provider_id
    and a.created_at > now() - interval '10 minutes';

  if v_attempts >= 5 then
    raise exception 'Provider test rate limit exceeded' using errcode = 'P0001';
  end if;

  insert into private.provider_test_attempts(actor_id, tenant_id, provider_id)
  values (p_actor_id, v_tenant, p_provider_id);

  return true;
end;
$$;
revoke all on function public.consume_provider_test_slot(uuid,text) from public, anon, authenticated;
grant execute on function public.consume_provider_test_slot(uuid,text) to service_role;

create or replace function public.get_provider_runtime_credentials(
  p_actor_id uuid,
  p_provider_id text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid;
  v_tenant_count integer;
  v_connection_id uuid;
  v_merchant_id text;
  v_secret_id uuid;
  v_secret_text text;
begin
  if p_actor_id is null or p_provider_id is null then
    raise exception 'Invalid provider runtime request' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = p_actor_id and p.role = 'owner' and p.is_active = true
  ) then
    raise exception 'Owner authorization required' using errcode = '42501';
  end if;

  select count(*), (array_agg(tm.tenant_id))[1]
    into v_tenant_count, v_tenant
  from private.tenant_memberships tm
  join private.tenants t on t.id = tm.tenant_id and t.status = 'active'
  where tm.user_id = p_actor_id and tm.role = 'owner' and tm.is_active = true;

  if v_tenant_count <> 1 then
    raise exception 'A single active tenant context is required' using errcode = '22023';
  end if;

  select pc.id, pc.merchant_id, s.vault_secret_id
    into v_connection_id, v_merchant_id, v_secret_id
  from public.tenant_provider_connections pc
  join private.tenant_provider_secrets s
    on s.tenant_id = pc.tenant_id and s.provider_id = pc.provider_id
  where pc.tenant_id = v_tenant
    and pc.provider_id = p_provider_id
    and pc.has_credentials = true
    and pc.connection_state <> 'disabled';

  if v_secret_id is null then
    raise exception 'Provider credentials are not available' using errcode = '22023';
  end if;

  select ds.decrypted_secret into v_secret_text
  from vault.decrypted_secrets ds
  where ds.id = v_secret_id;

  if v_secret_text is null then
    raise exception 'Vault secret is unavailable' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'tenant_id', v_tenant,
    'connection_id', v_connection_id,
    'provider_id', p_provider_id,
    'merchant_id', v_merchant_id,
    'credentials', v_secret_text::jsonb
  );
end;
$$;
revoke all on function public.get_provider_runtime_credentials(uuid,text) from public, anon, authenticated;
grant execute on function public.get_provider_runtime_credentials(uuid,text) to service_role;

create or replace function public.record_provider_test_audit(
  p_actor_id uuid,
  p_tenant_id uuid,
  p_provider_id text,
  p_action text,
  p_error_code text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_action not in ('connection_test_succeeded','connection_test_failed')
     or p_error_code is not null and length(p_error_code) > 80 then
    raise exception 'Invalid audit payload' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.profiles p
    join private.tenant_memberships tm on tm.user_id = p.id
    join private.tenants t on t.id = tm.tenant_id
    where p.id = p_actor_id and p.role = 'owner' and p.is_active = true
      and tm.tenant_id = p_tenant_id and tm.role = 'owner' and tm.is_active = true
      and t.status = 'active'
  ) then
    raise exception 'Owner tenant authorization required' using errcode = '42501';
  end if;

  insert into private.provider_connection_audit
    (tenant_id, actor_id, provider_id, action, details)
  values (
    p_tenant_id, p_actor_id, p_provider_id, p_action,
    jsonb_build_object('error_code', p_error_code)
  );
end;
$$;
revoke all on function public.record_provider_test_audit(uuid,uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.record_provider_test_audit(uuid,uuid,text,text,text) to service_role;
