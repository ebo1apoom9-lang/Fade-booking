-- Separate Opn Sandbox and Live credentials per tenant.
-- Other providers retain the existing "default" environment.

alter table public.tenant_provider_connections
  add column if not exists environment text not null default 'default';

update public.tenant_provider_connections
set environment = 'sandbox'
where provider_id = 'opn' and environment = 'default';

alter table public.tenant_provider_connections
  add constraint tenant_provider_connections_environment_check
  check (environment in ('default', 'sandbox', 'live'));

alter table private.tenant_provider_secrets
  drop constraint if exists tenant_provider_secrets_tenant_id_provider_id_fkey;

alter table public.tenant_provider_connections
  drop constraint if exists tenant_provider_connections_tenant_id_provider_id_key;
alter table public.tenant_provider_connections
  add constraint tenant_provider_connections_tenant_provider_environment_key
  unique (tenant_id, provider_id, environment);

alter table private.tenant_provider_secrets
  add column if not exists environment text not null default 'default';

update private.tenant_provider_secrets
set environment = 'sandbox'
where provider_id = 'opn' and environment = 'default';

alter table private.tenant_provider_secrets
  drop constraint if exists tenant_provider_secrets_tenant_id_provider_id_fkey;
alter table private.tenant_provider_secrets
  drop constraint if exists tenant_provider_secrets_pkey;
alter table private.tenant_provider_secrets
  add constraint tenant_provider_secrets_environment_check
  check (environment in ('default', 'sandbox', 'live'));
alter table private.tenant_provider_secrets
  add primary key (tenant_id, provider_id, environment);
alter table private.tenant_provider_secrets
  add constraint tenant_provider_secrets_tenant_provider_environment_fkey
  foreign key (tenant_id, provider_id, environment)
  references public.tenant_provider_connections(tenant_id, provider_id, environment)
  on delete cascade;

create or replace function private.mark_provider_credentials_saved()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.tenant_provider_connections
  set has_credentials = true
  where tenant_id = new.tenant_id
    and provider_id = new.provider_id
    and environment = new.environment;
  return new;
end;
$$;
revoke all on function private.mark_provider_credentials_saved() from public, anon, authenticated;

alter table private.provider_test_attempts
  add column if not exists environment text not null default 'default';
alter table private.provider_test_attempts
  add constraint provider_test_attempts_environment_check
  check (environment in ('default', 'sandbox', 'live'));

drop function if exists public.get_owner_payment_providers(uuid);
create function public.get_owner_payment_providers(p_tenant_id uuid default null)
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
  last_tested_at timestamptz,
  sandbox_has_credentials boolean,
  live_has_credentials boolean,
  sandbox_connection_state text,
  live_connection_state text,
  sandbox_last_tested_at timestamptz,
  live_last_tested_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    c.provider_id, c.display_name, c.category, c.credential_fields,
    c.adapter_ready, pc.id, coalesce(pc.connection_state, 'not_configured'),
    coalesce(pc.enabled, false), pc.merchant_id,
    coalesce(pc.has_credentials, false), pc.credentials_updated_at, pc.last_tested_at,
    coalesce(sb.has_credentials, false), coalesce(lv.has_credentials, false),
    coalesce(sb.connection_state, 'not_configured'),
    coalesce(lv.connection_state, 'not_configured'),
    sb.last_tested_at, lv.last_tested_at
  from public.payment_provider_catalog c
  left join public.tenant_provider_connections pc
    on pc.provider_id = c.provider_id
    and pc.tenant_id = private.resolve_owner_tenant(p_tenant_id)
    and pc.environment = case when c.provider_id = 'opn' then 'sandbox' else 'default' end
  left join public.tenant_provider_connections sb
    on sb.provider_id = c.provider_id
    and sb.tenant_id = private.resolve_owner_tenant(p_tenant_id)
    and sb.environment = 'sandbox'
    and c.provider_id = 'opn'
  left join public.tenant_provider_connections lv
    on lv.provider_id = c.provider_id
    and lv.tenant_id = private.resolve_owner_tenant(p_tenant_id)
    and lv.environment = 'live'
    and c.provider_id = 'opn'
  where c.directory_status <> 'deprecated'
  order by case c.category when 'bank' then 1 when 'gateway' then 2 else 3 end, c.display_name;
$$;
revoke all on function public.get_owner_payment_providers(uuid) from public, anon;
grant execute on function public.get_owner_payment_providers(uuid) to authenticated;

drop function if exists public.save_owner_payment_provider_credentials(text,jsonb,text,uuid);
create function public.save_owner_payment_provider_credentials(
  p_provider_id text,
  p_credentials jsonb,
  p_merchant_id text default null,
  p_tenant_id uuid default null,
  p_environment text default 'default'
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
  v_environment text := coalesce(nullif(btrim(p_environment), ''), 'default');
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

  if p_provider_id = 'opn' and v_environment not in ('sandbox', 'live') then
    raise exception 'Opn credentials require sandbox or live environment' using errcode = '22023';
  end if;
  if p_provider_id <> 'opn' and v_environment <> 'default' then
    raise exception 'Environment selection is not supported for this provider' using errcode = '22023';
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

  if p_provider_id = 'opn' then
    if not (p_credentials ? 'public_key') or not (p_credentials ? 'secret_key') then
      raise exception 'Opn requires both public_key and secret_key' using errcode = '22023';
    end if;
    if v_environment = 'sandbox' and (
      (p_credentials ->> 'public_key') !~ '^pkey_test_[A-Za-z0-9]+$'
      or (p_credentials ->> 'secret_key') !~ '^skey_test_[A-Za-z0-9]+$'
    ) then
      raise exception 'Sandbox environment requires Opn test keys' using errcode = '22023';
    end if;
    if v_environment = 'live' and (
      (p_credentials ->> 'public_key') !~ '^pkey_[A-Za-z0-9]+$'
      or (p_credentials ->> 'secret_key') !~ '^skey_[A-Za-z0-9]+$'
      or (p_credentials ->> 'public_key') like 'pkey_test_%'
      or (p_credentials ->> 'secret_key') like 'skey_test_%'
    ) then
      raise exception 'Live environment requires Opn live keys' using errcode = '22023';
    end if;
  end if;

  insert into public.tenant_provider_connections
    (tenant_id, provider_id, environment, merchant_id, connection_state, enabled,
     credentials_updated_at, last_tested_at, last_test_success, last_test_error_code, updated_at)
  values
    (v_tenant, p_provider_id, v_environment, nullif(btrim(p_merchant_id), ''),
     'configured', false, v_now, null, null, null, v_now)
  on conflict (tenant_id, provider_id, environment) do update set
    merchant_id = excluded.merchant_id,
    connection_state = 'configured',
    enabled = false,
    credentials_updated_at = v_now,
    last_tested_at = null,
    last_test_success = null,
    last_test_error_code = null,
    updated_at = v_now
  returning id into v_connection_id;

  v_secret_name := 'fade-provider-' || v_tenant::text || '-' || p_provider_id || '-' || v_environment;
  select s.vault_secret_id into v_secret_id
  from private.tenant_provider_secrets s
  where s.tenant_id = v_tenant
    and s.provider_id = p_provider_id
    and s.environment = v_environment;

  if v_secret_id is null then
    v_secret_id := vault.create_secret(
      p_credentials::text,
      v_secret_name,
      'FADE tenant payment provider credentials; environment=' || v_environment || '; never expose to client',
      null
    );
    insert into private.tenant_provider_secrets (tenant_id, provider_id, environment, vault_secret_id, updated_at)
    values (v_tenant, p_provider_id, v_environment, v_secret_id, v_now);
  else
    perform vault.update_secret(
      v_secret_id,
      p_credentials::text,
      v_secret_name,
      'FADE tenant payment provider credentials; environment=' || v_environment || '; never expose to client',
      null
    );
    update private.tenant_provider_secrets
      set updated_at = v_now
      where tenant_id = v_tenant and provider_id = p_provider_id and environment = v_environment;
  end if;

  insert into private.provider_connection_audit
    (tenant_id, actor_id, provider_id, action, details)
  values
    (v_tenant, auth.uid(), p_provider_id, 'credentials_saved',
     jsonb_build_object('environment', v_environment,
                        'merchant_id_present', nullif(btrim(p_merchant_id), '') is not null,
                        'credential_fields', (select jsonb_agg(fields.key) from jsonb_object_keys(p_credentials) as fields(key))));

  return jsonb_build_object(
    'connection_id', v_connection_id,
    'provider_id', p_provider_id,
    'environment', v_environment,
    'connection_state', 'configured',
    'enabled', false,
    'has_credentials', true,
    'credentials_updated_at', v_now
  );
end;
$$;
revoke all on function public.save_owner_payment_provider_credentials(text,jsonb,text,uuid,text) from public, anon;
grant execute on function public.save_owner_payment_provider_credentials(text,jsonb,text,uuid,text) to authenticated;

drop function if exists public.consume_provider_test_slot(uuid,text);
create function public.consume_provider_test_slot(
  p_actor_id uuid,
  p_provider_id text,
  p_environment text default 'default'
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
  v_environment text := coalesce(nullif(btrim(p_environment), ''), 'default');
begin
  if p_actor_id is null or p_provider_id is null then
    raise exception 'Invalid test request' using errcode = '22023';
  end if;
  if v_environment not in ('default', 'sandbox', 'live') then
    raise exception 'Invalid provider environment' using errcode = '22023';
  end if;
  if p_provider_id = 'opn' and v_environment <> 'sandbox' then
    raise exception 'Only Opn Sandbox connection tests are supported' using errcode = '22023';
  end if;
  if p_provider_id <> 'opn' and v_environment <> 'default' then
    raise exception 'Environment selection is not supported for this provider' using errcode = '22023';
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
      and pc.environment = v_environment
      and pc.has_credentials = true
  ) then
    raise exception 'Provider credentials are not configured' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_actor_id::text || ':' || p_provider_id || ':' || v_environment, 0));

  select count(*) into v_attempts
  from private.provider_test_attempts a
  where a.actor_id = p_actor_id
    and a.provider_id = p_provider_id
    and a.environment = v_environment
    and a.created_at > now() - interval '10 minutes';

  if v_attempts >= 5 then
    raise exception 'Provider test rate limit exceeded' using errcode = 'P0001';
  end if;

  insert into private.provider_test_attempts(actor_id, tenant_id, provider_id, environment)
  values (p_actor_id, v_tenant, p_provider_id, v_environment);

  return true;
end;
$$;
revoke all on function public.consume_provider_test_slot(uuid,text,text) from public, anon, authenticated;
grant execute on function public.consume_provider_test_slot(uuid,text,text) to service_role;

drop function if exists public.get_provider_runtime_credentials(uuid,text);
create function public.get_provider_runtime_credentials(
  p_actor_id uuid,
  p_provider_id text,
  p_environment text default 'default'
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
  v_environment text := coalesce(nullif(btrim(p_environment), ''), 'default');
begin
  if p_actor_id is null or p_provider_id is null then
    raise exception 'Invalid provider runtime request' using errcode = '22023';
  end if;
  if v_environment not in ('default', 'sandbox', 'live') then
    raise exception 'Invalid provider environment' using errcode = '22023';
  end if;
  if p_provider_id = 'opn' and v_environment <> 'sandbox' then
    raise exception 'Only Opn Sandbox runtime is supported' using errcode = '22023';
  end if;
  if p_provider_id <> 'opn' and v_environment <> 'default' then
    raise exception 'Environment selection is not supported for this provider' using errcode = '22023';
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
    on s.tenant_id = pc.tenant_id
    and s.provider_id = pc.provider_id
    and s.environment = pc.environment
  where pc.tenant_id = v_tenant
    and pc.provider_id = p_provider_id
    and pc.environment = v_environment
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
    'environment', v_environment,
    'merchant_id', v_merchant_id,
    'credentials', v_secret_text::jsonb
  );
end;
$$;
revoke all on function public.get_provider_runtime_credentials(uuid,text,text) from public, anon, authenticated;
grant execute on function public.get_provider_runtime_credentials(uuid,text,text) to service_role;

drop function if exists public.record_provider_test_audit(uuid,uuid,text,text,text);
create function public.record_provider_test_audit(
  p_actor_id uuid,
  p_tenant_id uuid,
  p_provider_id text,
  p_action text,
  p_error_code text default null,
  p_environment text default 'default'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_action not in ('connection_test_succeeded','connection_test_failed')
     or p_error_code is not null and length(p_error_code) > 80
     or p_environment not in ('default','sandbox','live') then
    raise exception 'Invalid audit payload' using errcode = '22023';
  end if;

  if p_provider_id = 'opn' and p_environment <> 'sandbox'
     or p_provider_id <> 'opn' and p_environment <> 'default' then
    raise exception 'Invalid provider environment' using errcode = '22023';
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
    jsonb_build_object('environment', p_environment, 'error_code', p_error_code)
  );
end;
$$;
revoke all on function public.record_provider_test_audit(uuid,uuid,text,text,text,text) from public, anon, authenticated;
grant execute on function public.record_provider_test_audit(uuid,uuid,text,text,text,text) to service_role;

comment on column public.tenant_provider_connections.environment is
  'Credential/runtime environment. Opn uses isolated sandbox and live rows; other providers use default.';
comment on table private.tenant_provider_secrets is
  'Private tenant/provider/environment mapping to Supabase Vault secret UUIDs; never exposed through the Data API.';
