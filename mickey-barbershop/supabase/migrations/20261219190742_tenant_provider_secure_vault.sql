-- Tenant-aware provider configuration with Vault-backed credentials.
-- Credentials are never returned by any RPC and are not readable through the Data API.

create schema if not exists private;

create table if not exists private.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  status text not null default 'active' check (status in ('active','suspended')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists private.tenant_memberships (
  tenant_id uuid not null references private.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','barber')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);

alter table private.tenants enable row level security;
alter table private.tenant_memberships enable row level security;
revoke all on private.tenants, private.tenant_memberships from anon, authenticated;

do $$
declare
  v_owner uuid;
  v_count integer;
  v_tenant uuid;
begin
  select count(*) into v_count
  from public.profiles
  where role = 'owner' and is_active = true;
  select p.id into v_owner from public.profiles p where p.role = 'owner' and p.is_active = true limit 1;

  if v_count <> 1 then
    raise exception 'Expected exactly one active owner for initial tenant bootstrap; found %', v_count;
  end if;

  insert into private.tenants (name, slug, created_by)
  values ('FADE Barber Studio', 'fade-barber-studio', v_owner)
  on conflict (slug) do update set name = excluded.name
  returning id into v_tenant;

  insert into private.tenant_memberships (tenant_id, user_id, role, is_active)
  values (v_tenant, v_owner, 'owner', true)
  on conflict (tenant_id, user_id) do update
    set role = 'owner', is_active = true;
end;
$$;

create or replace function private.resolve_owner_tenant(p_tenant_id uuid default null)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_count integer;
  v_tenant uuid;
begin
  if v_user is null or not exists (
    select 1 from public.profiles p
    where p.id = v_user and p.role = 'owner' and p.is_active = true
  ) then
    raise exception 'Owner authorization required' using errcode = '42501';
  end if;

  if p_tenant_id is not null then
    select tm.tenant_id into v_tenant
    from private.tenant_memberships tm
    join private.tenants t on t.id = tm.tenant_id and t.status = 'active'
    where tm.user_id = v_user and tm.role = 'owner' and tm.is_active = true
      and tm.tenant_id = p_tenant_id;
    if v_tenant is null then
      raise exception 'Tenant access denied' using errcode = '42501';
    end if;
    return v_tenant;
  end if;

  select count(*), (array_agg(tm.tenant_id))[1] into v_count, v_tenant
  from private.tenant_memberships tm
  join private.tenants t on t.id = tm.tenant_id and t.status = 'active'
  where tm.user_id = v_user and tm.role = 'owner' and tm.is_active = true;

  if v_count <> 1 then
    raise exception 'A single active tenant context is required' using errcode = '22023';
  end if;
  return v_tenant;
end;
$$;
revoke all on function private.resolve_owner_tenant(uuid) from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.resolve_owner_tenant(uuid) to authenticated;

create table if not exists public.payment_provider_catalog (
  provider_id text primary key,
  display_name text not null,
  category text not null check (category in ('bank','gateway','verification')),
  credential_fields text[] not null default '{}',
  adapter_ready boolean not null default false,
  directory_status text not null default 'planned' check (directory_status in ('planned','available','deprecated')),
  created_at timestamptz not null default now()
);
alter table public.payment_provider_catalog enable row level security;
revoke all on public.payment_provider_catalog from anon, authenticated;
grant select on public.payment_provider_catalog to authenticated;
drop policy if exists payment_provider_catalog_authenticated_read on public.payment_provider_catalog;
create policy payment_provider_catalog_authenticated_read
on public.payment_provider_catalog for select to authenticated using (true);

insert into public.payment_provider_catalog (provider_id, display_name, category, credential_fields) values
('kbank','KBank','bank',array['api_key','api_secret','webhook_secret','certificate']),
('scb','SCB','bank',array['client_id','client_secret','api_key','api_secret','webhook_secret','certificate']),
('bbl','Bangkok Bank','bank',array['api_key','api_secret','merchant_key','webhook_secret','certificate']),
('krungsri','Krungsri','bank',array['client_id','client_secret','api_key','api_secret','webhook_secret','certificate']),
('krungthai','Krungthai','bank',array['client_id','client_secret','api_key','api_secret','webhook_secret','certificate']),
('ttb','ttb','bank',array['client_id','client_secret','api_key','api_secret','webhook_secret']),
('uob','UOB','bank',array['client_id','client_secret','api_key','api_secret','certificate']),
('gsb','GSB','bank',array['client_id','client_secret','api_key','api_secret','webhook_secret']),
('opn','Opn Payments','gateway',array['public_key','secret_key','webhook_secret']),
('gbprimepay','GB Prime Pay','gateway',array['merchant_key','api_key','api_secret','webhook_secret']),
('2c2p','2C2P','gateway',array['secret_key','webhook_secret','private_key']),
('easyslip','EasySlip','verification',array['api_key'])
on conflict (provider_id) do update set
  display_name = excluded.display_name,
  category = excluded.category,
  credential_fields = excluded.credential_fields;

create table if not exists public.tenant_provider_connections (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references private.tenants(id) on delete cascade,
  provider_id text not null references public.payment_provider_catalog(provider_id) on delete restrict,
  merchant_id text,
  connection_state text not null default 'not_configured'
    check (connection_state in ('not_configured','configured','connected','error','disabled')),
  enabled boolean not null default false,
  credentials_updated_at timestamptz,
  last_tested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, provider_id)
);
alter table public.tenant_provider_connections enable row level security;
revoke all on public.tenant_provider_connections from anon, authenticated;
grant select on public.tenant_provider_connections to authenticated;
drop policy if exists tenant_provider_connections_owner_read on public.tenant_provider_connections;
create policy tenant_provider_connections_owner_read
on public.tenant_provider_connections for select to authenticated
using (tenant_id = (select private.resolve_owner_tenant(tenant_id)));

create table if not exists private.tenant_provider_secrets (
  tenant_id uuid not null,
  provider_id text not null,
  vault_secret_id uuid not null,
  updated_at timestamptz not null default now(),
  primary key (tenant_id, provider_id),
  foreign key (tenant_id, provider_id)
    references public.tenant_provider_connections(tenant_id, provider_id) on delete cascade
);
alter table private.tenant_provider_secrets enable row level security;
revoke all on private.tenant_provider_secrets from anon, authenticated;

create table if not exists private.provider_connection_audit (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references private.tenants(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  provider_id text not null references public.payment_provider_catalog(provider_id),
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table private.provider_connection_audit enable row level security;
revoke all on private.provider_connection_audit from anon, authenticated;

create or replace function public.get_owner_payment_providers(p_tenant_id uuid default null)
returns table (
  provider_id text,
  display_name text,
  category text,
  credential_fields text[],
  adapter_ready boolean,
  connection_id uuid,
  connection_state text,
  enabled boolean,
  merchant_id text,
  has_credentials boolean,
  credentials_updated_at timestamptz,
  last_tested_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tenant uuid;
begin
  v_tenant := private.resolve_owner_tenant(p_tenant_id);
  return query
  select c.provider_id, c.display_name, c.category, c.credential_fields,
    c.adapter_ready, pc.id, coalesce(pc.connection_state, 'not_configured'),
    coalesce(pc.enabled, false), pc.merchant_id,
    (s.vault_secret_id is not null), pc.credentials_updated_at, pc.last_tested_at
  from public.payment_provider_catalog c
  left join public.tenant_provider_connections pc
    on pc.provider_id = c.provider_id and pc.tenant_id = v_tenant
  left join private.tenant_provider_secrets s
    on s.provider_id = c.provider_id and s.tenant_id = v_tenant
  where c.directory_status <> 'deprecated'
  order by case c.category when 'bank' then 1 when 'gateway' then 2 else 3 end, c.display_name;
end;
$$;
revoke all on function public.get_owner_payment_providers(uuid) from public, anon;
grant execute on function public.get_owner_payment_providers(uuid) to authenticated;

create or replace function public.save_owner_payment_provider_credentials(
  p_provider_id text,
  p_credentials jsonb,
  p_merchant_id text default null,
  p_tenant_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid;
  v_allowed text[];
  v_key text;
  v_connection_id uuid;
  v_secret_id uuid;
  v_secret_name text;
  v_now timestamptz := now();
begin
  v_tenant := private.resolve_owner_tenant(p_tenant_id);

  if p_merchant_id is not null and (length(p_merchant_id) > 128 or p_merchant_id ~ '[[:cntrl:]]') then
    raise exception 'Invalid merchant ID' using errcode = '22023';
  end if;

  if p_credentials is null or jsonb_typeof(p_credentials) <> 'object'
     or octet_length(p_credentials::text) > 20000 then
    raise exception 'Credentials must be a JSON object under 20 KB' using errcode = '22023';
  end if;

  select credential_fields into v_allowed
  from public.payment_provider_catalog
  where provider_id = p_provider_id and directory_status <> 'deprecated';
  if v_allowed is null then
    raise exception 'Unknown payment provider' using errcode = '22023';
  end if;

  if p_credentials = '{}'::jsonb then
    raise exception 'Enter at least one credential' using errcode = '22023';
  end if;

  for v_key in select jsonb_object_keys(p_credentials) loop
    if not (v_key = any(v_allowed)) then
      raise exception 'Unsupported credential field: %', v_key using errcode = '22023';
    end if;
    if jsonb_typeof(p_credentials -> v_key) is distinct from 'string'
       or nullif(btrim(p_credentials ->> v_key), '') is null then
      raise exception 'Credential values must be non-empty strings' using errcode = '22023';
    end if;
  end loop;

  insert into public.tenant_provider_connections
    (tenant_id, provider_id, merchant_id, connection_state, enabled, credentials_updated_at, updated_at)
  values
    (v_tenant, p_provider_id, nullif(btrim(p_merchant_id), ''), 'configured', false, v_now, v_now)
  on conflict (tenant_id, provider_id) do update set
    merchant_id = excluded.merchant_id,
    connection_state = 'configured',
    enabled = false,
    credentials_updated_at = v_now,
    updated_at = v_now
  returning id into v_connection_id;

  v_secret_name := 'fade-provider-' || v_tenant::text || '-' || p_provider_id;
  select s.vault_secret_id into v_secret_id
  from private.tenant_provider_secrets s
  where s.tenant_id = v_tenant and s.provider_id = p_provider_id;

  if v_secret_id is null then
    v_secret_id := vault.create_secret(
      p_credentials::text,
      v_secret_name,
      'FADE tenant payment provider credentials; never expose to client',
      null
    );
    insert into private.tenant_provider_secrets (tenant_id, provider_id, vault_secret_id, updated_at)
    values (v_tenant, p_provider_id, v_secret_id, v_now);
  else
    perform vault.update_secret(
      v_secret_id,
      p_credentials::text,
      v_secret_name,
      'FADE tenant payment provider credentials; never expose to client',
      null
    );
    update private.tenant_provider_secrets
      set updated_at = v_now
      where tenant_id = v_tenant and provider_id = p_provider_id;
  end if;

  insert into private.provider_connection_audit
    (tenant_id, actor_id, provider_id, action, details)
  values
    (v_tenant, auth.uid(), p_provider_id, 'credentials_saved',
     jsonb_build_object('merchant_id_present', nullif(btrim(p_merchant_id), '') is not null,
                        'credential_fields', (select jsonb_agg(fields.key) from jsonb_object_keys(p_credentials) as fields(key))));

  return jsonb_build_object(
    'connection_id', v_connection_id,
    'provider_id', p_provider_id,
    'connection_state', 'configured',
    'enabled', false,
    'has_credentials', true,
    'credentials_updated_at', v_now
  );
end;
$$;
revoke all on function public.save_owner_payment_provider_credentials(text,jsonb,text,uuid) from public, anon;
grant execute on function public.save_owner_payment_provider_credentials(text,jsonb,text,uuid) to authenticated;

comment on table public.tenant_provider_connections is
  'Non-secret provider configuration metadata, isolated by tenant. Secret material is stored only in Supabase Vault.';
comment on table private.tenant_provider_secrets is
  'Private mapping from tenant/provider to Supabase Vault secret UUID; never exposed through the Data API.';
comment on function public.save_owner_payment_provider_credentials(text,jsonb,text,uuid) is
  'Owner-only credential write endpoint. Secrets are stored in Supabase Vault and never returned.';
