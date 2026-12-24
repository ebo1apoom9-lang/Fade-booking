-- Booking and team-schedule tenant isolation.
-- This migration deliberately fails closed if legacy staff cannot be mapped
-- unambiguously to one active tenant. It does not mutate remote databases.

do $$
declare
  v_active_tenants integer;
  v_unmapped_staff integer;
  v_unmapped_bookings integer;
begin
  select count(*) into v_active_tenants
  from private.tenants where status = 'active';

  if v_active_tenants = 0 then
    raise exception 'Tenant isolation migration aborted: no active tenant exists';
  end if;

  if v_active_tenants = 1 then
    insert into private.tenant_memberships (tenant_id, user_id, role, is_active)
    select t.id, p.id, p.role, p.is_active
    from private.tenants t
    cross join public.profiles p
    where t.status = 'active'
      and p.role in ('owner', 'manager', 'barber')
      and not exists (
        select 1 from private.tenant_memberships tm
        where tm.user_id = p.id
          and tm.tenant_id = t.id
      )
    on conflict (tenant_id, user_id) do update
      set role = excluded.role, is_active = excluded.is_active;
  end if;

  select count(*) into v_unmapped_staff
  from public.profiles p
  where p.is_active = true
    and p.role in ('owner', 'manager', 'barber')
    and (
      select count(*)
      from private.tenant_memberships tm
      join private.tenants t on t.id = tm.tenant_id and t.status = 'active'
      where tm.user_id = p.id and tm.role = p.role and tm.is_active = true
    ) <> 1;

  if v_unmapped_staff > 0 then
    raise exception 'Tenant isolation migration aborted: % active staff accounts do not map to exactly one active tenant. Assign memberships explicitly first.', v_unmapped_staff;
  end if;

  if exists (
    select 1
    from private.tenant_memberships tm
    join private.tenants t on t.id = tm.tenant_id and t.status = 'active'
    where tm.is_active = true
    group by tm.user_id
    having count(*) > 1
  ) then
    raise exception 'Tenant isolation migration aborted: a staff identity has multiple active tenant memberships. This release requires one active shop per staff account.';
  end if;

  select count(*) into v_unmapped_bookings
  from public.bookings b
  where (
    select count(*)
    from private.tenant_memberships tm
    join private.tenants t on t.id = tm.tenant_id and t.status = 'active'
    where tm.user_id = b.barber_id and tm.role = 'barber'
  ) <> 1;

  if v_unmapped_bookings > 0 then
    raise exception 'Tenant isolation migration aborted: % existing bookings have a barber with missing or ambiguous tenant membership.', v_unmapped_bookings;
  end if;
end;
$$;

-- The current global profile/availability model supports one active shop per staff account.
create unique index if not exists tenant_memberships_one_active_tenant_per_user
  on private.tenant_memberships (user_id)
  where is_active = true;

create or replace function private.current_staff_tenant()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select tm.tenant_id
  from public.profiles p
  join private.tenant_memberships tm
    on tm.user_id = p.id and tm.role = p.role and tm.is_active = true
  join private.tenants t on t.id = tm.tenant_id and t.status = 'active'
  where p.id = (select auth.uid())
    and p.is_active = true
    and p.role in ('owner', 'manager', 'barber')
    and (
      select count(*)
      from private.tenant_memberships tm2
      join private.tenants t2 on t2.id = tm2.tenant_id and t2.status = 'active'
      where tm2.user_id = p.id and tm2.role = p.role and tm2.is_active = true
    ) = 1
  limit 1;
$$;

revoke all on function private.current_staff_tenant() from public, anon;
grant execute on function private.current_staff_tenant() to authenticated;

alter table public.bookings
  add column if not exists tenant_id uuid;

update public.bookings b
set tenant_id = (
  select tm.tenant_id
  from private.tenant_memberships tm
  join private.tenants t on t.id = tm.tenant_id and t.status = 'active'
  where tm.user_id = b.barber_id and tm.role = 'barber'
  limit 1
)
where b.tenant_id is null;

do $$
begin
  if exists (select 1 from public.bookings where tenant_id is null) then
    raise exception 'Tenant isolation migration aborted: one or more bookings could not be assigned to a tenant';
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'bookings_tenant_id_fkey'
      and conrelid = 'public.bookings'::regclass
  ) then
    alter table public.bookings
      add constraint bookings_tenant_id_fkey
      foreign key (tenant_id) references private.tenants(id) on delete restrict;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'bookings_tenant_barber_membership_fkey'
      and conrelid = 'public.bookings'::regclass
  ) then
    alter table public.bookings
      add constraint bookings_tenant_barber_membership_fkey
      foreign key (tenant_id, barber_id)
      references private.tenant_memberships(tenant_id, user_id)
      on delete restrict;
  end if;
end;
$$;

alter table public.bookings alter column tenant_id set not null;
create index if not exists bookings_tenant_starts_at_idx
  on public.bookings (tenant_id, starts_at desc);
create index if not exists bookings_tenant_barber_starts_at_idx
  on public.bookings (tenant_id, barber_id, starts_at);

create or replace function private.assign_booking_tenant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant_id uuid;
  v_membership_count integer;
begin
  select count(*), (array_agg(tm.tenant_id))[1]
    into v_membership_count, v_tenant_id
  from private.tenant_memberships tm
  join private.tenants t on t.id = tm.tenant_id and t.status = 'active'
  join public.profiles p on p.id = tm.user_id
    and p.role = 'barber' and p.is_active = true
  where tm.user_id = new.barber_id
    and tm.role = 'barber'
    and tm.is_active = true;

  if v_membership_count <> 1 then
    raise exception 'The assigned barber must belong to exactly one active tenant'
      using errcode = '23514';
  end if;

  if new.tenant_id is not null and new.tenant_id <> v_tenant_id then
    raise exception 'Booking tenant must match the assigned barber tenant'
      using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' and old.tenant_id is not null
     and old.tenant_id <> v_tenant_id then
    raise exception 'A booking cannot be moved between tenants'
      using errcode = '23514';
  end if;

  new.tenant_id := v_tenant_id;
  return new;
end;
$$;

revoke all on function private.assign_booking_tenant() from public, anon, authenticated;
drop trigger if exists bookings_assign_tenant on public.bookings;
create trigger bookings_assign_tenant
before insert or update of barber_id, tenant_id
on public.bookings
for each row execute function private.assign_booking_tenant();

-- A staff identity resolves to one tenant only. Fail closed if membership is ambiguous.
drop policy if exists bookings_staff_read on public.bookings;
drop policy if exists bookings_owner_read on public.bookings;
drop policy if exists bookings_barber_read_own on public.bookings;
drop policy if exists bookings_barber_read_team on public.bookings;
drop policy if exists "bookings_owner_manage" on public.bookings;

create policy bookings_owner_read on public.bookings
for select to authenticated
using (
  (select private.is_owner())
  and tenant_id = (select private.current_staff_tenant())
);

create policy bookings_barber_read_team on public.bookings
for select to authenticated
using (
  (select private.is_active_barber())
  and tenant_id = (select private.current_staff_tenant())
);

create policy bookings_owner_manage on public.bookings
for all to authenticated
using (
  (select private.is_owner())
  and tenant_id = (select private.current_staff_tenant())
)
with check (
  (select private.is_owner())
  and tenant_id = (select private.current_staff_tenant())
);

-- Customer records remain global identities; shop staff can only see a customer
-- when that customer has a booking in the staff member's own tenant.
drop policy if exists customers_staff_read on public.customers;
drop policy if exists customers_owner_read on public.customers;
drop policy if exists customers_owner_manage on public.customers;

create policy customers_owner_read on public.customers
for select to authenticated
using (
  (select private.is_owner())
  and exists (
    select 1 from public.bookings b
    where b.customer_id = customers.id
      and b.tenant_id = (select private.current_staff_tenant())
  )
);

create policy customers_owner_manage on public.customers
for all to authenticated
using (
  (select private.is_owner())
  and exists (
    select 1 from public.bookings b
    where b.customer_id = customers.id
      and b.tenant_id = (select private.current_staff_tenant())
  )
)
with check (
  (select private.is_owner())
  and exists (
    select 1 from public.bookings b
    where b.customer_id = customers.id
      and b.tenant_id = (select private.current_staff_tenant())
  )
);

-- Scope staff profile reads for authenticated shop staff to their own tenant.
drop policy if exists profiles_read_staff on public.profiles;
create policy profiles_read_staff on public.profiles
for select to authenticated
using (
  id = (select auth.uid())
  or (
    (select private.is_owner())
    and exists (
      select 1 from private.tenant_memberships tm
      where tm.user_id = profiles.id
        and tm.tenant_id = (select private.current_staff_tenant())
        and tm.role = profiles.role
        and tm.is_active = true
    )
  )
  or (
    (select private.is_active_barber())
    and role = 'barber'
    and is_active = true
    and exists (
      select 1 from private.tenant_memberships tm
      where tm.user_id = profiles.id
        and tm.tenant_id = (select private.current_staff_tenant())
        and tm.role = 'barber'
        and tm.is_active = true
    )
  )
  or (
    (select private.has_staff_permission('schedule.view'))
    and role = 'barber'
    and is_active = true
    and exists (
      select 1 from private.tenant_memberships tm
      where tm.user_id = profiles.id
        and tm.tenant_id = (select private.current_staff_tenant())
        and tm.role = 'barber'
        and tm.is_active = true
    )
  )
);

drop policy if exists "profiles_owner_manage" on public.profiles;
create policy profiles_owner_manage on public.profiles
for all to authenticated
using (
  (select private.is_owner())
  and exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = profiles.id
      and tm.tenant_id = (select private.current_staff_tenant())
      and tm.role = profiles.role
      and tm.is_active = true
  )
)
with check (
  (select private.is_owner())
  and exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = profiles.id
      and tm.tenant_id = (select private.current_staff_tenant())
      and tm.role = profiles.role
      and tm.is_active = true
  )
);

-- Owner availability controls are tenant scoped.
drop policy if exists "days_off_staff_read" on public.barber_weekly_days_off;
drop policy if exists "days_off_owner_manage" on public.barber_weekly_days_off;
create policy days_off_staff_read on public.barber_weekly_days_off
for select to authenticated
using (
  (select private.is_owner())
  and exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = barber_weekly_days_off.barber_id
      and tm.tenant_id = (select private.current_staff_tenant())
      and tm.role = 'barber' and tm.is_active = true
  )
  or barber_id = (select auth.uid())
);

create policy days_off_owner_manage on public.barber_weekly_days_off
for all to authenticated
using (
  (select private.is_owner())
  and exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = barber_weekly_days_off.barber_id
      and tm.tenant_id = (select private.current_staff_tenant())
      and tm.role = 'barber' and tm.is_active = true
  )
)
with check (
  (select private.is_owner())
  and exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = barber_weekly_days_off.barber_id
      and tm.tenant_id = (select private.current_staff_tenant())
      and tm.role = 'barber' and tm.is_active = true
  )
);

drop policy if exists "blocks_staff_read" on public.barber_time_blocks;
drop policy if exists "blocks_owner_manage" on public.barber_time_blocks;
drop policy if exists owner_manage_barber_time_blocks on public.barber_time_blocks;
create policy blocks_staff_read on public.barber_time_blocks
for select to authenticated
using (
  (
    (select private.is_owner())
    or barber_id = (select auth.uid())
    or (select private.is_active_barber())
  )
  and exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = barber_time_blocks.barber_id
      and tm.tenant_id = (select private.current_staff_tenant())
      and tm.role = 'barber' and tm.is_active = true
  )
);

create policy blocks_owner_manage on public.barber_time_blocks
for all to authenticated
using (
  (select private.is_owner())
  and exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = barber_time_blocks.barber_id
      and tm.tenant_id = (select private.current_staff_tenant())
      and tm.role = 'barber' and tm.is_active = true
  )
)
with check (
  (select private.is_owner())
  and exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = barber_time_blocks.barber_id
      and tm.tenant_id = (select private.current_staff_tenant())
      and tm.role = 'barber' and tm.is_active = true
  )
);

drop policy if exists barber_leaves_staff_read on public.barber_leaves;
drop policy if exists barber_leaves_owner_manage on public.barber_leaves;
create policy barber_leaves_staff_read on public.barber_leaves
for select to authenticated
using (
  (
    (select private.is_owner())
    or barber_id = (select auth.uid())
    or (select private.is_active_barber())
  )
  and exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = barber_leaves.barber_id
      and tm.tenant_id = (select private.current_staff_tenant())
      and tm.role = 'barber' and tm.is_active = true
  )
);

create policy barber_leaves_owner_manage on public.barber_leaves
for all to authenticated
using (
  (select private.is_owner())
  and exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = barber_leaves.barber_id
      and tm.tenant_id = (select private.current_staff_tenant())
      and tm.role = 'barber' and tm.is_active = true
  )
)
with check (
  (select private.is_owner())
  and exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = barber_leaves.barber_id
      and tm.tenant_id = (select private.current_staff_tenant())
      and tm.role = 'barber' and tm.is_active = true
  )
);

-- Manager availability access is restricted to barbers in the same tenant.
drop policy if exists manager_read_barber_weekly_days_off on public.barber_weekly_days_off;
create policy manager_read_barber_weekly_days_off
on public.barber_weekly_days_off for select to authenticated
using (
  (select private.has_staff_permission('schedule.view'))
  and exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = barber_weekly_days_off.barber_id
      and tm.tenant_id = (select private.current_staff_tenant())
      and tm.role = 'barber' and tm.is_active = true
  )
);

drop policy if exists manager_manage_barber_weekly_days_off on public.barber_weekly_days_off;
create policy manager_manage_barber_weekly_days_off
on public.barber_weekly_days_off for all to authenticated
using (
  (select private.has_staff_permission('schedule.manage'))
  and exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = barber_weekly_days_off.barber_id
      and tm.tenant_id = (select private.current_staff_tenant())
      and tm.role = 'barber' and tm.is_active = true
  )
)
with check (
  (select private.has_staff_permission('schedule.manage'))
  and exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = barber_weekly_days_off.barber_id
      and tm.tenant_id = (select private.current_staff_tenant())
      and tm.role = 'barber' and tm.is_active = true
  )
);

drop policy if exists manager_read_barber_time_blocks on public.barber_time_blocks;
create policy manager_read_barber_time_blocks
on public.barber_time_blocks for select to authenticated
using (
  (select private.has_staff_permission('schedule.view'))
  and exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = barber_time_blocks.barber_id
      and tm.tenant_id = (select private.current_staff_tenant())
      and tm.role = 'barber' and tm.is_active = true
  )
);

drop policy if exists manager_manage_barber_time_blocks on public.barber_time_blocks;
create policy manager_manage_barber_time_blocks
on public.barber_time_blocks for all to authenticated
using (
  (select private.has_staff_permission('schedule.manage'))
  and exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = barber_time_blocks.barber_id
      and tm.tenant_id = (select private.current_staff_tenant())
      and tm.role = 'barber' and tm.is_active = true
  )
)
with check (
  (select private.has_staff_permission('schedule.manage'))
  and exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = barber_time_blocks.barber_id
      and tm.tenant_id = (select private.current_staff_tenant())
      and tm.role = 'barber' and tm.is_active = true
  )
  and barber_time_blocks.ends_at > barber_time_blocks.starts_at
  and not (select private.has_active_booking_overlap(
    barber_time_blocks.barber_id,
    barber_time_blocks.starts_at,
    barber_time_blocks.ends_at
  ))
);

drop policy if exists manager_read_barber_leaves on public.barber_leaves;
create policy manager_read_barber_leaves
on public.barber_leaves for select to authenticated
using (
  (select private.has_staff_permission('schedule.view'))
  and exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = barber_leaves.barber_id
      and tm.tenant_id = (select private.current_staff_tenant())
      and tm.role = 'barber' and tm.is_active = true
  )
);

drop policy if exists manager_manage_barber_leaves on public.barber_leaves;
create policy manager_manage_barber_leaves
on public.barber_leaves for all to authenticated
using (
  (select private.has_staff_permission('schedule.manage'))
  and exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = barber_leaves.barber_id
      and tm.tenant_id = (select private.current_staff_tenant())
      and tm.role = 'barber' and tm.is_active = true
  )
)
with check (
  (select private.has_staff_permission('schedule.manage'))
  and exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = barber_leaves.barber_id
      and tm.tenant_id = (select private.current_staff_tenant())
      and tm.role = 'barber' and tm.is_active = true
  )
);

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
declare
  v_tenant_id uuid;
begin
  if auth.uid() is null
     or not (select private.has_staff_permission('schedule.view')) then
    raise exception 'Not authorized to view the team schedule' using errcode = '42501';
  end if;

  v_tenant_id := private.current_staff_tenant();
  if v_tenant_id is null then
    raise exception 'A single active tenant context is required' using errcode = '42501';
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
  where b.tenant_id = v_tenant_id
  order by b.starts_at desc
  limit 1000;
end;
$$;

revoke all on function public.get_manager_schedule() from public, anon;
grant execute on function public.get_manager_schedule() to authenticated;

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
    when (select private.has_staff_permission('schedule.manage'))
      and p_ends_at > p_starts_at
      and exists (
        select 1 from private.tenant_memberships tm
        where tm.user_id = p_barber_id
          and tm.tenant_id = (select private.current_staff_tenant())
          and tm.role = 'barber' and tm.is_active = true
      )
    then exists (
      select 1 from public.bookings b
      where b.tenant_id = (select private.current_staff_tenant())
        and b.barber_id = p_barber_id
        and b.status in ('Pending', 'Confirmed', 'Checked In', 'In Progress')
        and tstzrange(b.starts_at, b.ends_at, '[)')
            && tstzrange(p_starts_at, p_ends_at, '[)')
    )
    else false
  end;
$$;

revoke all on function private.has_active_booking_overlap(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function private.has_active_booking_overlap(uuid, timestamptz, timestamptz) to authenticated;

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
  v_tenant_id uuid;
  v_range_start timestamptz;
  v_range_end timestamptz;
begin
  if auth.uid() is null
     or not (select private.has_staff_permission('schedule.manage')) then
    raise exception 'Not authorized to manage team availability' using errcode = '42501';
  end if;

  v_tenant_id := private.current_staff_tenant();
  if v_tenant_id is null then
    raise exception 'A single active tenant context is required' using errcode = '42501';
  end if;

  if p_start_date is null or p_end_date is null or p_end_date < p_start_date then
    raise exception 'Invalid leave date range' using errcode = '22023';
  end if;

  if not exists (
    select 1 from private.tenant_memberships tm
    join public.profiles p on p.id = tm.user_id
    where tm.user_id = p_barber_id
      and tm.tenant_id = v_tenant_id
      and tm.role = 'barber'
      and tm.is_active = true
      and p.role = 'barber'
      and p.is_active = true
  ) then
    raise exception 'Active Barber not found in this tenant' using errcode = 'P0002';
  end if;

  v_range_start := (p_start_date::timestamp at time zone 'Asia/Bangkok');
  v_range_end := ((p_end_date + 1)::timestamp at time zone 'Asia/Bangkok');

  select count(*)::integer into v_count
  from public.bookings b
  where b.tenant_id = v_tenant_id
    and b.barber_id = p_barber_id
    and b.status in ('Pending', 'Confirmed', 'Checked In', 'In Progress')
    and b.starts_at < v_range_end
    and b.ends_at > v_range_start;

  return coalesce(v_count, 0);
end;
$$;

revoke all on function public.get_manager_leave_conflict_count(uuid, date, date) from public, anon;
grant execute on function public.get_manager_leave_conflict_count(uuid, date, date) to authenticated;

comment on column public.bookings.tenant_id is
  'Immutable shop ownership for a booking, assigned from the active tenant membership of its barber.';

-- Role assignment must not let one shop promote or demote a customer
-- whose booking history belongs to another tenant.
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

  if p_role is null or p_role not in ('customer', 'barber', 'manager', 'owner') then
    raise exception 'Invalid role' using errcode = '22023';
  end if;

  select c.auth_user_id, c.full_name, c.phone
    into v_user_id, v_name, v_phone
  from public.customers c
  where c.id = p_customer_id
    and not exists (
      select 1 from public.bookings b
      where b.customer_id = c.id and b.tenant_id <> v_tenant_id
    );

  if v_user_id is null then
    raise exception 'Customer account is not available for staff assignment in this shop' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.bookings b
    where b.customer_id = p_customer_id and b.tenant_id <> v_tenant_id
  ) then
    raise exception 'This customer has booking history with another shop; staff role assignment requires a separate staff invitation' using errcode = '42501';
  end if;

  if exists (
    select 1 from private.tenant_memberships tm
    where tm.user_id = v_user_id
      and tm.is_active = true
      and tm.tenant_id <> v_tenant_id
  ) then
    raise exception 'This account already belongs to another active shop' using errcode = '23505';
  end if;

  select p.role into v_current_role
  from public.profiles p
  where p.id = v_user_id;

  if v_current_role = 'owner' and p_role <> 'owner' then
    select count(*) into v_owner_count
    from private.tenant_memberships tm
    where tm.tenant_id = v_tenant_id
      and tm.role = 'owner'
      and tm.is_active = true;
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
    -- Preserve the historical tenant reference for old bookings; the inactive
    -- membership no longer grants staff access and can be reactivated elsewhere.
    update private.tenant_memberships
    set is_active = false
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
    jsonb_build_object('previous_role', coalesce(v_current_role, 'customer'), 'new_role', p_role,
                       'tenant_id', v_tenant_id)
  );

  return query
  select p_customer_id, v_user_id, v_name, p_role;
end;
$$;

revoke all on function public.owner_set_customer_role(uuid, text) from public, anon;
grant execute on function public.owner_set_customer_role(uuid, text) to authenticated;
