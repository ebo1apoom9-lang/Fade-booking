-- Allow the team to handle another barber's booking without changing its original assignment.
-- Every actor identity is derived from auth.uid(); browser-supplied user IDs are never trusted.

alter table public.bookings
  add column if not exists created_by uuid references public.profiles(id) on delete set null,
  add column if not exists updated_by uuid references public.profiles(id) on delete set null,
  add column if not exists handled_by uuid references public.profiles(id) on delete set null,
  add column if not exists handled_at timestamptz,
  add column if not exists payment_received_by uuid references public.profiles(id) on delete set null,
  add column if not exists payment_received_at timestamptz,
  add column if not exists closed_by uuid references public.profiles(id) on delete set null,
  add column if not exists closed_at timestamptz;

create or replace function private.set_booking_actor_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.updated_by := auth.uid();
  elsif auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;

revoke all on function private.set_booking_actor_columns() from public, anon, authenticated;

drop trigger if exists bookings_set_actor_columns on public.bookings;
create trigger bookings_set_actor_columns
before insert or update on public.bookings
for each row execute function private.set_booking_actor_columns();

create or replace function private.is_customer_in_barber_team(p_customer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.is_active_barber())
    and exists (
      select 1
      from public.bookings b
      join public.profiles assigned_barber on assigned_barber.id = b.barber_id
      where b.customer_id = p_customer_id
        and assigned_barber.role = 'barber'
        and assigned_barber.is_active = true
        and b.status not in ('Cancelled', 'Expired', 'No Show')
    );
$$;

revoke all on function private.is_customer_in_barber_team(uuid) from public, anon;
grant execute on function private.is_customer_in_barber_team(uuid) to authenticated;

create or replace function private.is_active_team_barber(p_barber_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_barber_id and p.role = 'barber' and p.is_active = true
  );
$$;

revoke all on function private.is_active_team_barber(uuid) from public, anon;
grant execute on function private.is_active_team_barber(uuid) to authenticated;

drop policy if exists bookings_barber_read_own on public.bookings;
drop policy if exists bookings_barber_read_team on public.bookings;
create policy bookings_barber_read_team
on public.bookings
for select
to authenticated
using (
  (select private.is_active_barber())
  and (select private.is_active_team_barber(barber_id))
);

drop policy if exists customers_barber_read_assigned on public.customers;
drop policy if exists customers_barber_read_team on public.customers;
create policy customers_barber_read_team
on public.customers
for select
to authenticated
using ((select private.is_customer_in_barber_team(id)));

-- Keep direct table updates closed. Only the checked workflow RPC below can mutate staff bookings.
create or replace function private.guard_booking_sensitive_updates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if (select private.is_owner()) then
    return new;
  end if;

  if (select private.is_active_barber())
     or ((select private.is_active_manager()) and (select private.has_staff_permission('schedule.manage'))) then
    if (to_jsonb(new) - array[
      'status', 'is_late', 'checked_in_at', 'completed_at',
      'cancelled_at', 'cancelled_by', 'cancellation_reason', 'updated_at',
      'payment_status', 'handled_by', 'handled_at',
      'payment_received_by', 'payment_received_at', 'closed_by', 'closed_at', 'updated_by'
    ]) is distinct from
       (to_jsonb(old) - array[
      'status', 'is_late', 'checked_in_at', 'completed_at',
      'cancelled_at', 'cancelled_by', 'cancellation_reason', 'updated_at',
      'payment_status', 'handled_by', 'handled_at',
      'payment_received_by', 'payment_received_at', 'closed_by', 'closed_at', 'updated_by'
    ]) then
      raise exception 'Staff cannot change booking ownership, assignment, price, source or internal fields';
    end if;
    return new;
  end if;

  if (to_jsonb(new) - array['status','cancelled_at','cancelled_by','cancellation_reason','updated_at','updated_by'])
     is distinct from
     (to_jsonb(old) - array['status','cancelled_at','cancelled_by','cancellation_reason','updated_at','updated_by']) then
    raise exception 'Only authorized shop staff may change this booking';
  end if;
  return new;
end;
$$;

create or replace function public.staff_update_booking_workflow(
  p_booking_id uuid,
  p_action text,
  p_note text default null
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_is_owner boolean;
  v_is_barber boolean;
  v_is_manager boolean;
  v_booking public.bookings%rowtype;
  v_old_status text;
  v_old_payment_status text;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  v_is_owner := (select private.is_owner());
  v_is_barber := (select private.is_active_barber());
  v_is_manager := (select private.is_active_manager())
    and (select private.has_staff_permission('schedule.manage'));

  if not (v_is_owner or v_is_barber or v_is_manager) then
    raise exception 'Not authorized to manage team bookings' using errcode = '42501';
  end if;

  if p_action is null or p_action not in ('claim', 'confirm', 'check_in', 'start', 'mark_paid', 'complete', 'cancel', 'no_show') then
    raise exception 'Unsupported booking action' using errcode = '22023';
  end if;

  select b.* into v_booking
  from public.bookings b
  where b.id = p_booking_id
  for update;

  if not found then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = v_booking.barber_id and p.role = 'barber' and p.is_active = true
  ) then
    raise exception 'Booking is not assigned to an active team barber' using errcode = '42501';
  end if;

  v_old_status := v_booking.status;
  v_old_payment_status := v_booking.payment_status;

  if p_action = 'claim' then
    if v_booking.status in ('Cancelled', 'Completed', 'Expired', 'No Show') then
      raise exception 'This booking is no longer available to claim';
    end if;
    if v_booking.handled_by is not null and v_booking.handled_by <> v_actor then
      raise exception 'This booking has already been claimed by another team member';
    end if;
    update public.bookings
      set handled_by = v_actor,
          handled_at = coalesce(handled_at, now()),
          updated_at = now()
      where id = p_booking_id returning * into v_booking;

  elsif p_action = 'confirm' then
    if v_booking.status <> 'Pending' then raise exception 'Only pending bookings can be confirmed'; end if;
    update public.bookings set status = 'Confirmed', updated_at = now()
      where id = p_booking_id returning * into v_booking;

  elsif p_action = 'check_in' then
    if v_booking.status not in ('Pending', 'Confirmed') then raise exception 'This booking cannot be checked in'; end if;
    if v_is_barber and not v_is_manager and not v_is_owner
       and v_booking.handled_by is not null and v_booking.handled_by <> v_actor then
      raise exception 'This booking is being handled by another barber';
    end if;
    update public.bookings
      set status = 'Checked In',
          checked_in_at = coalesce(checked_in_at, now()),
          handled_by = coalesce(handled_by, v_actor),
          handled_at = coalesce(handled_at, now()),
          updated_at = now()
      where id = p_booking_id returning * into v_booking;

  elsif p_action = 'start' then
    if v_booking.status <> 'Checked In' then raise exception 'Check the customer in before starting service'; end if;
    if v_booking.handled_by is not null and v_booking.handled_by <> v_actor and v_is_barber then
      raise exception 'This booking is being handled by another barber';
    end if;
    update public.bookings
      set status = 'In Progress',
          handled_by = coalesce(handled_by, v_actor),
          handled_at = coalesce(handled_at, now()),
          updated_at = now()
      where id = p_booking_id returning * into v_booking;

  elsif p_action = 'mark_paid' then
    if v_booking.status in ('Cancelled', 'Expired', 'No Show') then
      raise exception 'Payment cannot be recorded for this booking';
    end if;
    if v_booking.payment_status = 'Paid' then
      raise exception 'This booking is already marked as paid';
    end if;
    if v_booking.payment_status not in ('Unpaid', 'Rejected') then
      raise exception 'This payment status cannot be changed through staff collection';
    end if;
    update public.bookings
      set payment_status = 'Paid',
          payment_received_by = v_actor,
          payment_received_at = now(),
          updated_at = now()
      where id = p_booking_id returning * into v_booking;

  elsif p_action = 'complete' then
    if v_booking.status <> 'In Progress' then raise exception 'Only an in-progress service can be closed'; end if;
    if v_booking.payment_status <> 'Paid' then raise exception 'Record payment before closing the job'; end if;
    update public.bookings
      set status = 'Completed',
          completed_at = coalesce(completed_at, now()),
          closed_by = v_actor,
          closed_at = now(),
          updated_at = now()
      where id = p_booking_id returning * into v_booking;

  elsif p_action = 'cancel' then
    if v_booking.status in ('Cancelled', 'Completed', 'Expired', 'No Show') then
      raise exception 'This booking cannot be cancelled';
    end if;
    if v_is_barber and not (v_is_manager or v_is_owner)
       and v_booking.barber_id <> v_actor
       and v_booking.handled_by is distinct from v_actor then
      raise exception 'Only the assigned or handling barber can cancel this booking';
    end if;
    update public.bookings
      set status = 'Cancelled',
          cancelled_at = now(),
          cancelled_by = v_actor,
          cancellation_reason = coalesce(nullif(trim(p_note), ''), 'Cancelled by staff'),
          updated_at = now()
      where id = p_booking_id returning * into v_booking;

  elsif p_action = 'no_show' then
    if v_booking.status not in ('Pending', 'Confirmed', 'Checked In') then
      raise exception 'This booking cannot be marked as no-show';
    end if;
    if v_is_barber and not (v_is_manager or v_is_owner)
       and v_booking.barber_id <> v_actor
       and v_booking.handled_by is distinct from v_actor then
      raise exception 'Only the assigned or handling barber can mark this booking as no-show';
    end if;
    update public.bookings set status = 'No Show', updated_at = now()
      where id = p_booking_id returning * into v_booking;
  end if;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
  values (
    v_actor,
    'staff_booking_' || p_action,
    'booking',
    p_booking_id::text,
    jsonb_build_object(
      'previous_status', v_old_status,
      'new_status', v_booking.status,
      'previous_payment_status', v_old_payment_status,
      'new_payment_status', v_booking.payment_status,
      'handled_by', v_booking.handled_by,
      'payment_received_by', v_booking.payment_received_by,
      'closed_by', v_booking.closed_by,
      'note', nullif(trim(p_note), '')
    )
  );

  return v_booking;
end;
$$;

revoke all on function public.staff_update_booking_workflow(uuid, text, text) from public, anon;
grant execute on function public.staff_update_booking_workflow(uuid, text, text) to authenticated;

create or replace function public.get_manager_booking_schedule()
returns table (
  id uuid,
  booking_code text,
  service_name_snapshot text,
  price_thb_snapshot integer,
  starts_at timestamptz,
  ends_at timestamptz,
  status text,
  source text,
  barber_id uuid,
  customer_name text,
  customer_phone text,
  barber_name text,
  payment_status text,
  handled_by uuid,
  handled_by_name text,
  payment_received_by uuid,
  payment_received_by_name text,
  closed_by uuid,
  closed_by_name text,
  created_by uuid,
  updated_by uuid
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
    b.id, b.booking_code::text, b.service_name_snapshot, b.price_thb_snapshot,
    b.starts_at, b.ends_at, b.status, b.source, b.barber_id,
    c.full_name, c.phone, assigned.full_name, b.payment_status,
    b.handled_by, handler.full_name,
    b.payment_received_by, receiver.full_name,
    b.closed_by, closer.full_name,
    b.created_by, b.updated_by
  from public.bookings b
  join public.customers c on c.id = b.customer_id
  join public.profiles assigned on assigned.id = b.barber_id
  left join public.profiles handler on handler.id = b.handled_by
  left join public.profiles receiver on receiver.id = b.payment_received_by
  left join public.profiles closer on closer.id = b.closed_by
  order by b.starts_at desc
  limit 1000;
end;
$$;

revoke all on function public.get_manager_booking_schedule() from public, anon;
grant execute on function public.get_manager_booking_schedule() to authenticated;







NOTIFY pgrst, 'reload schema';



