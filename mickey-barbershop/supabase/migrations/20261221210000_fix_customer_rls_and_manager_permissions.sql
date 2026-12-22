-- Repair customer/barber RLS recursion and Manager permission RPC ambiguity.
-- Safe additive migration: does not apply or alter the held tenant-isolation migration.

create or replace function private.is_customer_owner(p_customer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.customers c
    where c.id = p_customer_id
      and c.auth_user_id = (select auth.uid())
  );
$$;

create or replace function private.is_customer_assigned_to_current_barber(p_customer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select private.is_active_barber())
    and exists (
      select 1
      from public.bookings b
      where b.customer_id = p_customer_id
        and b.barber_id = (select auth.uid())
    );
$$;

revoke all on function private.is_customer_owner(uuid) from public, anon;
revoke all on function private.is_customer_assigned_to_current_barber(uuid) from public, anon;
grant execute on function private.is_customer_owner(uuid) to authenticated;
grant execute on function private.is_customer_assigned_to_current_barber(uuid) to authenticated;

drop policy if exists bookings_customer_read_own on public.bookings;
create policy bookings_customer_read_own
on public.bookings for select to authenticated
using ((select private.is_customer_owner(customer_id)));

drop policy if exists customers_barber_read_assigned on public.customers;
create policy customers_barber_read_assigned
on public.customers for select to authenticated
using ((select private.is_customer_assigned_to_current_barber(id)));

-- Use an explicit constraint target to avoid collision with the RETURNS TABLE
-- output variable named user_id in PL/pgSQL.
create or replace function public.owner_set_manager_permissions(
  p_user_id uuid,
  p_permissions text[]
)
returns table(user_id uuid, permission_key text, enabled boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_permissions text[] := coalesce(p_permissions, array[]::text[]);
  v_tenant_id uuid;
begin
  if auth.uid() is null or not (select private.is_owner()) then
    raise exception 'Only the owner can manage staff permissions' using errcode = '42501';
  end if;

  v_tenant_id := private.resolve_owner_tenant(null);

  if not exists (
    select 1
    from public.profiles p
    join private.tenant_memberships tm
      on tm.user_id = p.id
     and tm.tenant_id = v_tenant_id
     and tm.role = 'manager'
     and tm.is_active = true
    where p.id = p_user_id
      and p.role = 'manager'
      and p.is_active = true
  ) then
    raise exception 'Active Manager account not found' using errcode = 'P0002';
  end if;

  if exists (
    select 1
    from unnest(v_permissions) as requested(permission_key)
    where requested.permission_key not in ('schedule.view', 'schedule.manage')
  ) then
    raise exception 'Unsupported staff permission' using errcode = '22023';
  end if;

  if 'schedule.manage' = any(v_permissions)
     and not ('schedule.view' = any(v_permissions)) then
    v_permissions := array_append(v_permissions, 'schedule.view');
  end if;

  delete from public.staff_permissions sp
  where sp.user_id = p_user_id;

  insert into public.staff_permissions
    (user_id, permission_key, enabled, updated_by, updated_at)
  select p_user_id, requested.permission_key, true, auth.uid(), now()
  from unnest(v_permissions) as requested(permission_key)
  on conflict on constraint staff_permissions_pkey do update
    set enabled = true,
        updated_by = auth.uid(),
        updated_at = now();

  return query
  select sp.user_id, sp.permission_key, sp.enabled
  from public.staff_permissions sp
  where sp.user_id = p_user_id
  order by sp.permission_key;
end;
$$;

revoke all on function public.owner_set_manager_permissions(uuid, text[]) from public, anon;
grant execute on function public.owner_set_manager_permissions(uuid, text[]) to authenticated;
