-- Phase 1: Team Management foundation and Manager role.
-- Manager access is explicitly permissioned; Owner privileges remain unchanged.

alter table public.profiles
  drop constraint if exists profiles_role_check;

alter table public.profiles
  add constraint profiles_role_check
  check (role = any (array['owner'::text, 'manager'::text, 'barber'::text, 'customer'::text]));

-- Keep the tenant membership model in sync with the new staff role.
alter table private.tenant_memberships
  drop constraint if exists tenant_memberships_role_check;
alter table private.tenant_memberships
  add constraint tenant_memberships_role_check
  check (role in ('owner', 'manager', 'barber'));
create unique index if not exists tenant_memberships_one_active_manager_per_user
  on private.tenant_memberships(user_id)
  where role = 'manager' and is_active = true;

create table if not exists public.staff_permissions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  permission_key text not null check (permission_key in ('schedule.view', 'schedule.manage')),
  enabled boolean not null default false,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (user_id, permission_key)
);

alter table public.staff_permissions enable row level security;
revoke all on public.staff_permissions from anon, public;
grant select, insert, update, delete on public.staff_permissions to authenticated;

drop policy if exists staff_permissions_owner_manage on public.staff_permissions;
create policy staff_permissions_owner_manage
  on public.staff_permissions for all to authenticated
  using (
    private.is_owner()
    and exists (
      select 1 from private.tenant_memberships tm
      where tm.user_id = staff_permissions.user_id
        and tm.tenant_id = (select private.resolve_owner_tenant(null))
        and tm.role = 'manager' and tm.is_active = true
    )
  )
  with check (
    private.is_owner()
    and exists (
      select 1 from private.tenant_memberships tm
      where tm.user_id = staff_permissions.user_id
        and tm.tenant_id = (select private.resolve_owner_tenant(null))
        and tm.role = 'manager' and tm.is_active = true
    )
  );

drop policy if exists staff_permissions_manager_read_own on public.staff_permissions;

create or replace function private.is_active_manager()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (
    select count(*) = 1
    from public.profiles p
    join private.tenant_memberships tm
      on tm.user_id = p.id and tm.role = 'manager' and tm.is_active = true
    join private.tenants t
      on t.id = tm.tenant_id and t.status = 'active'
    where p.id = (select auth.uid())
      and p.role = 'manager'
      and p.is_active = true
  );
$$;

create or replace function private.has_staff_permission(p_permission_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select private.is_owner()) then true
    when not (select private.is_active_manager()) then false
    when p_permission_key = 'schedule.view' then exists (
      select 1
      from public.staff_permissions sp
      where sp.user_id = (select auth.uid())
        and sp.permission_key in ('schedule.view', 'schedule.manage')
        and sp.enabled = true
    )
    else exists (
      select 1
      from public.staff_permissions sp
      where sp.user_id = (select auth.uid())
        and sp.permission_key = p_permission_key
        and sp.enabled = true
    )
  end;
$$;

revoke all on function private.is_active_manager() from public, anon;
revoke all on function private.has_staff_permission(text) from public, anon;
grant execute on function private.is_active_manager() to authenticated;
grant execute on function private.has_staff_permission(text) to authenticated;

create policy staff_permissions_manager_read_own
  on public.staff_permissions for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_manager()));

-- A Manager can only receive permissions from the Owner.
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
    select 1 from public.profiles p
    join private.tenant_memberships tm
      on tm.user_id = p.id and tm.tenant_id = v_tenant_id
      and tm.role = 'manager' and tm.is_active = true
    where p.id = p_user_id and p.role = 'manager' and p.is_active = true
  ) then
    raise exception 'Active Manager account not found' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from unnest(v_permissions) as requested(permission_key)
    where requested.permission_key not in ('schedule.view', 'schedule.manage')
  ) then
    raise exception 'Unsupported staff permission' using errcode = '22023';
  end if;

  if 'schedule.manage' = any(v_permissions) and not ('schedule.view' = any(v_permissions)) then
    v_permissions := array_append(v_permissions, 'schedule.view');
  end if;

  delete from public.staff_permissions sp where sp.user_id = p_user_id;

  insert into public.staff_permissions(user_id, permission_key, enabled, updated_by, updated_at)
  select p_user_id, requested.permission_key, true, auth.uid(), now()
  from unnest(v_permissions) as requested(permission_key)
  on conflict (user_id, permission_key) do update
    set enabled = true, updated_by = auth.uid(), updated_at = now();

  return query
  select sp.user_id, sp.permission_key, sp.enabled
  from public.staff_permissions sp
  where sp.user_id = p_user_id
  order by sp.permission_key;
end;
$$;

revoke all on function public.owner_set_manager_permissions(uuid, text[]) from public, anon;
grant execute on function public.owner_set_manager_permissions(uuid, text[]) to authenticated;

-- Extend the existing Owner-only account role workflow to include Manager.
create or replace function public.owner_set_customer_role(
  p_customer_id uuid,
  p_role text
)
returns table(customer_id uuid, auth_user_id uuid, full_name text, role text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_name text;
  v_phone text;
  v_current_role text;
  v_owner_count integer;
  v_tenant_id uuid;
begin
  if auth.uid() is null or not (select private.is_owner()) then
    raise exception 'Only the owner can change account roles' using errcode = '42501';
  end if;

  v_tenant_id := private.resolve_owner_tenant(null);

  if p_role not in ('customer', 'barber', 'manager', 'owner') then
    raise exception 'Invalid role' using errcode = '22023';
  end if;

  select c.auth_user_id, c.full_name, c.phone
    into v_user_id, v_name, v_phone
  from public.customers c
  where c.id = p_customer_id;

  if v_user_id is null then
    raise exception 'Customer account is not linked to a login account' using errcode = 'P0002';
  end if;

  select p.role into v_current_role
  from public.profiles p
  where p.id = v_user_id;

  if v_current_role = 'owner' and p_role <> 'owner' then
    select count(*) into v_owner_count
    from public.profiles p
    where p.role = 'owner' and p.is_active = true;
    if v_owner_count <= 1 then
      raise exception 'Cannot change the last active owner account' using errcode = '23514';
    end if;
  end if;

  insert into public.profiles (id, full_name, role, phone, is_active, updated_at)
  values (v_user_id, v_name, p_role, v_phone, true, now())
  on conflict (id) do update
    set full_name = excluded.full_name,
        role = excluded.role,
        phone = excluded.phone,
        is_active = true,
        updated_at = now();

  if p_role in ('owner', 'manager', 'barber') then
    insert into private.tenant_memberships(tenant_id, user_id, role, is_active)
    values (v_tenant_id, v_user_id, p_role, true)
    on conflict (tenant_id, user_id) do update
      set role = excluded.role, is_active = true;
  else
    delete from private.tenant_memberships
    where tenant_id = v_tenant_id and user_id = v_user_id;
  end if;

  if p_role = 'manager' then
    insert into public.staff_permissions(user_id, permission_key, enabled, updated_by, updated_at)
    values (v_user_id, 'schedule.view', true, auth.uid(), now())
    on conflict (user_id, permission_key) do nothing;
  else
    delete from public.staff_permissions where user_id = v_user_id;
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    'change_account_role',
    'customer',
    p_customer_id::text,
    jsonb_build_object('previous_role', coalesce(v_current_role, 'customer'), 'new_role', p_role)
  );

  return query
  select p_customer_id, v_user_id, v_name, p_role;
end;
$$;

revoke all on function public.owner_set_customer_role(uuid, text) from public, anon;
grant execute on function public.owner_set_customer_role(uuid, text) to authenticated;

-- Managers receive a privacy-limited schedule feed, not direct access to booking/customer tables.
create or replace function public.get_manager_schedule()
returns table (
  id uuid,
  booking_code text,
  service_name_snapshot text,
  starts_at timestamptz,
  ends_at timestamptz,
  status text,
  source text,
  barber_id uuid,
  customer_name text,
  barber_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not (select private.has_staff_permission('schedule.view')) then
    raise exception 'Not authorized to view the team schedule' using errcode = '42501';
  end if;

  return query
  select
    b.id,
    b.booking_code::text,
    b.service_name_snapshot,
    b.starts_at,
    b.ends_at,
    b.status,
    b.source,
    b.barber_id,
    c.full_name,
    p.full_name
  from public.bookings b
  join public.customers c on c.id = b.customer_id
  join public.profiles p on p.id = b.barber_id
  order by b.starts_at desc
  limit 1000;
end;
$$;

revoke all on function public.get_manager_schedule() from public, anon;
grant execute on function public.get_manager_schedule() to authenticated;

-- Managers may see staff profiles only when they have schedule access.
drop policy if exists profiles_read_staff on public.profiles;
create policy profiles_read_staff on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or (select private.is_owner())
  or ((select private.is_active_barber()) and role = 'barber' and is_active = true)
  or ((select private.has_staff_permission('schedule.view')) and role = 'barber' and is_active = true)
);

-- Schedule data: read permission is separate from the ability to edit availability.
drop policy if exists manager_read_barber_weekly_days_off on public.barber_weekly_days_off;
create policy manager_read_barber_weekly_days_off
  on public.barber_weekly_days_off for select to authenticated
  using ((select private.has_staff_permission('schedule.view')));

drop policy if exists manager_manage_barber_weekly_days_off on public.barber_weekly_days_off;
create policy manager_manage_barber_weekly_days_off
  on public.barber_weekly_days_off for all to authenticated
  using ((select private.has_staff_permission('schedule.manage')))
  with check (
    (select private.has_staff_permission('schedule.manage'))
    and exists (
      select 1 from public.profiles p
      where p.id = barber_weekly_days_off.barber_id
        and p.role = 'barber' and p.is_active = true
    )
  );

drop policy if exists manager_read_barber_time_blocks on public.barber_time_blocks;
create policy manager_read_barber_time_blocks
  on public.barber_time_blocks for select to authenticated
  using ((select private.has_staff_permission('schedule.view')));

drop policy if exists manager_manage_barber_time_blocks on public.barber_time_blocks;
create policy manager_manage_barber_time_blocks
  on public.barber_time_blocks for all to authenticated
  using ((select private.has_staff_permission('schedule.manage')))
  with check (
    (select private.has_staff_permission('schedule.manage'))
    and exists (
      select 1 from public.profiles p
      where p.id = barber_time_blocks.barber_id
        and p.role = 'barber' and p.is_active = true
    )
    and barber_time_blocks.ends_at > barber_time_blocks.starts_at
    and not exists (
      select 1 from public.bookings b
      where b.barber_id = barber_time_blocks.barber_id
        and b.status in ('Pending', 'Confirmed', 'Checked In', 'In Progress')
        and tstzrange(b.starts_at, b.ends_at, '[)')
            && tstzrange(barber_time_blocks.starts_at, barber_time_blocks.ends_at, '[)')
    )
  );

drop policy if exists manager_read_barber_leaves on public.barber_leaves;
create policy manager_read_barber_leaves
  on public.barber_leaves for select to authenticated
  using ((select private.has_staff_permission('schedule.view')));

drop policy if exists manager_manage_barber_leaves on public.barber_leaves;
create policy manager_manage_barber_leaves
  on public.barber_leaves for all to authenticated
  using ((select private.has_staff_permission('schedule.manage')))
  with check (
    (select private.has_staff_permission('schedule.manage'))
    and exists (
      select 1 from public.profiles p
      where p.id = barber_leaves.barber_id
        and p.role = 'barber' and p.is_active = true
    )
  );

drop policy if exists manager_read_shop_closed_dates on public.shop_closed_dates;
create policy manager_read_shop_closed_dates
  on public.shop_closed_dates for select to authenticated
  using ((select private.has_staff_permission('schedule.view')));

-- Keep Manager schedule tools from bypassing existing-booking conflict checks.
create or replace function private.has_active_booking_overlap(
  p_barber_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select private.has_staff_permission('schedule.manage')) then exists (
      select 1
      from public.bookings b
      where b.barber_id = p_barber_id
        and b.status in ('Pending', 'Confirmed', 'Checked In', 'In Progress')
        and tstzrange(b.starts_at, b.ends_at, '[)')
            && tstzrange(p_starts_at, p_ends_at, '[)')
    )
    else false
  end;
$$;

revoke all on function private.has_active_booking_overlap(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function private.has_active_booking_overlap(uuid, timestamptz, timestamptz) to authenticated;

drop policy if exists manager_manage_barber_time_blocks on public.barber_time_blocks;
create policy manager_manage_barber_time_blocks
  on public.barber_time_blocks for all to authenticated
  using ((select private.has_staff_permission('schedule.manage')))
  with check (
    (select private.has_staff_permission('schedule.manage'))
    and exists (
      select 1 from public.profiles p
      where p.id = barber_time_blocks.barber_id
        and p.role = 'barber' and p.is_active = true
    )
    and barber_time_blocks.ends_at > barber_time_blocks.starts_at
    and not (select private.has_active_booking_overlap(
      barber_time_blocks.barber_id,
      barber_time_blocks.starts_at,
      barber_time_blocks.ends_at
    ))
  );

-- Return only a conflict count to Managers; never expose booking/customer records.
create or replace function public.get_manager_leave_conflict_count(
  p_barber_id uuid,
  p_start_date date,
  p_end_date date
)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_range_start timestamptz;
  v_range_end timestamptz;
begin
  if auth.uid() is null or not (select private.has_staff_permission('schedule.manage')) then
    raise exception 'Not authorized to manage team availability' using errcode = '42501';
  end if;
  if p_end_date < p_start_date then
    raise exception 'Invalid leave date range' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = p_barber_id and p.role = 'barber' and p.is_active = true
  ) then
    raise exception 'Active Barber not found' using errcode = 'P0002';
  end if;

  v_range_start := (p_start_date::timestamp at time zone 'Asia/Bangkok');
  v_range_end := ((p_end_date + 1)::timestamp at time zone 'Asia/Bangkok');

  select count(*)::integer into v_count
  from public.bookings b
  where b.barber_id = p_barber_id
    and b.status in ('Pending', 'Confirmed', 'Checked In', 'In Progress')
    and b.starts_at < v_range_end
    and b.ends_at > v_range_start;

  return coalesce(v_count, 0);
end;
$$;

revoke all on function public.get_manager_leave_conflict_count(uuid, date, date) from public, anon;
grant execute on function public.get_manager_leave_conflict_count(uuid, date, date) to authenticated;
