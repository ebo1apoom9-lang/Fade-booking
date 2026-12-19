-- FADE Provider Adapter Runtime foundation.
-- Runtime secrets are retrievable only by the server-side service_role.

alter table public.payment_provider_catalog
  add column if not exists adapter_key text,
  add column if not exists adapter_version text,
  add column if not exists supported_operations text[] not null default '{}';

alter table public.tenant_provider_connections
  add column if not exists last_test_error_code text,
  add column if not exists last_test_success boolean;

create table if not exists private.provider_test_attempts (
  id bigint generated always as identity primary key,
  actor_id uuid not null references auth.users(id) on delete cascade,
  tenant_id uuid not null references private.tenants(id) on delete cascade,
  provider_id text not null references public.payment_provider_catalog(provider_id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table private.provider_test_attempts enable row level security;
revoke all on private.provider_test_attempts from anon, authenticated;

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

  select tm.tenant_id into v_tenant
  from private.tenant_memberships tm
  join private.tenants t on t.id = tm.tenant_id and t.status = 'active'
  where tm.user_id = p_actor_id and tm.role = 'owner' and tm.is_active = true
  limit 1;

  if v_tenant is null then
    raise exception 'Tenant access denied' using errcode = '42501';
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

  select tm.tenant_id into v_tenant
  from private.tenant_memberships tm
  join private.tenants t on t.id = tm.tenant_id and t.status = 'active'
  where tm.user_id = p_actor_id and tm.role = 'owner' and tm.is_active = true
  limit 1;

  if v_tenant is null then
    raise exception 'Tenant access denied' using errcode = '42501';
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

comment on function public.get_provider_runtime_credentials(uuid,text) is
  'Server-only secret retrieval for authenticated Edge Function runtime. Never grant to anon or authenticated.';
comment on function public.consume_provider_test_slot(uuid,text) is
  'Server-only per-owner/provider test rate limiter. Five attempts per ten minutes.';
