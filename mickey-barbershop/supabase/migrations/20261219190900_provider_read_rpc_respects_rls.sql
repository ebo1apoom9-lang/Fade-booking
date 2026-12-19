-- Keep provider listing under caller RLS instead of SECURITY DEFINER.
alter table public.tenant_provider_connections
  add column if not exists has_credentials boolean not null default false;

create or replace function private.mark_provider_credentials_saved()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.tenant_provider_connections
  set has_credentials = true
  where tenant_id = new.tenant_id and provider_id = new.provider_id;
  return new;
end;
$$;
revoke all on function private.mark_provider_credentials_saved() from public, anon, authenticated;

drop trigger if exists mark_provider_credentials_saved on private.tenant_provider_secrets;
create trigger mark_provider_credentials_saved
after insert or update on private.tenant_provider_secrets
for each row execute function private.mark_provider_credentials_saved();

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
language sql
stable
security invoker
set search_path = ''
as $$
  select c.provider_id, c.display_name, c.category, c.credential_fields,
    c.adapter_ready, pc.id, coalesce(pc.connection_state, 'not_configured'),
    coalesce(pc.enabled, false), pc.merchant_id,
    coalesce(pc.has_credentials, false), pc.credentials_updated_at, pc.last_tested_at
  from public.payment_provider_catalog c
  left join public.tenant_provider_connections pc
    on pc.provider_id = c.provider_id
    and pc.tenant_id = private.resolve_owner_tenant(p_tenant_id)
  where c.directory_status <> 'deprecated'
  order by case c.category when 'bank' then 1 when 'gateway' then 2 else 3 end, c.display_name;
$$;
revoke all on function public.get_owner_payment_providers(uuid) from public, anon;
grant execute on function public.get_owner_payment_providers(uuid) to authenticated;
