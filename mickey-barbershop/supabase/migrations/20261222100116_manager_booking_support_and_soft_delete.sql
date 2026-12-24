-- Give active Managers the same day-to-day booking and team-support capabilities as Barbers.
-- Schedule permissions remain Owner-configurable; newly promoted Managers receive both by default.
-- Booking removal is a reversible soft delete so payment and audit history are retained.

alter table public.bookings
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references public.profiles(id) on delete set null,
  add column if not exists deletion_reason text;

create or replace function private.seed_manager_default_permissions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'manager'
     and new.is_active = true
     and (
       tg_op = 'INSERT'
       or old.role is distinct from new.role
       or old.is_active is distinct from new.is_active
     ) then
    insert into public.staff_permissions(user_id, permission_key, enabled, updated_by, updated_at)
    values
      (new.id, 'schedule.view', true, auth.uid(), now()),
      (new.id, 'schedule.manage', true, auth.uid(), now())
    on conflict (user_id, permission_key) do update
      set enabled = true,
          updated_by = auth.uid(),
          updated_at = now();
  end if;
  return new;
end;
$$;

revoke all on function private.seed_manager_default_permissions() from public, anon, authenticated;
drop trigger if exists profiles_seed_manager_default_permissions on public.profiles;
create trigger profiles_seed_manager_default_permissions
after insert or update on public.profiles
for each row execute function private.seed_manager_default_permissions();

insert into public.staff_permissions(user_id, permission_key, enabled, updated_at)
select p.id, permission.permission_key, true, now()
from public.profiles p
cross join (values ('schedule.view'::text), ('schedule.manage'::text)) as permission(permission_key)
where p.role = 'manager' and p.is_active = true
on conflict (user_id, permission_key) do update
  set enabled = true, updated_at = now();

create or replace function public.create_owner_walkin_booking(
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_service_id uuid,
  p_starts_at timestamptz,
  p_barber_id uuid
)
returns table(
  booking_id uuid,
  booking_code text,
  queue_date date,
  queue_number integer,
  assigned_barber_id uuid,
  starts_at timestamptz,
  ends_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer_id uuid;
  v_service public.services%rowtype;
  v_barber public.profiles%rowtype;
  v_end timestamptz;
  v_local_start timestamp;
  v_booking_id uuid;
  v_booking_code text;
  v_queue_date date;
  v_queue_number integer;
  v_phone text;
  v_actor_role text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select p.role into v_actor_role
  from public.profiles p
  where p.id = auth.uid() and p.is_active = true;

  if not (
    private.is_owner()
    or private.is_active_barber()
    or (private.is_active_manager() and private.has_staff_permission('schedule.manage'))
  ) then
    raise exception 'Only active shop staff can add walk-in bookings' using errcode = '42501';
  end if;

  if nullif(trim(p_customer_name), '') is null then
    raise exception 'Customer name is required';
  end if;

  v_phone := regexp_replace(coalesce(p_customer_phone, ''), '[^0-9]', '', 'g');
  if length(v_phone) < 9 or length(v_phone) > 15 then
    raise exception 'Please enter a valid phone number';
  end if;

  select * into v_service
  from public.services s
  where s.id = p_service_id and s.is_active = true;
  if not found then raise exception 'Service is unavailable'; end if;

  select * into v_barber
  from public.profiles p
  where p.id = p_barber_id and p.role = 'barber' and p.is_active = true;
  if not found then raise exception 'Please select an active barber'; end if;

  if p_starts_at is null then raise exception 'Start time is required'; end if;

  v_local_start := p_starts_at at time zone 'Asia/Bangkok';
  v_end := p_starts_at + make_interval(mins => v_service.duration_minutes);

  if exists (
    select 1 from public.shop_weekly_closed_days d
    where d.weekday = extract(dow from v_local_start)::smallint
  ) then
    raise exception 'The shop is closed on the selected day';
  end if;

  if (v_local_start)::date <> (now() at time zone 'Asia/Bangkok')::date
     or p_starts_at < now() - interval '30 minutes'
     or extract(hour from v_local_start) < 10
     or extract(minute from v_local_start) not in (0, 30)
     or (v_end at time zone 'Asia/Bangkok')::time > time '20:00' then
    raise exception 'Walk-in bookings must be scheduled today during opening hours';
  end if;

  if exists (
    select 1 from public.barber_weekly_days_off d
    where d.barber_id = p_barber_id
      and d.weekday = extract(dow from v_local_start)::smallint
  ) then
    raise exception 'This barber is off today';
  end if;

  if exists (
    select 1 from public.barber_time_blocks b
    where b.barber_id = p_barber_id
      and tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(p_starts_at, v_end, '[)')
  ) then
    raise exception 'This barber is unavailable at the selected time';
  end if;

  select c.id into v_customer_id
  from public.customers c
  where c.phone = v_phone
  limit 1;

  if v_customer_id is null then
    insert into public.customers(full_name, phone, email, marketing_consent)
    values(trim(p_customer_name), v_phone, nullif(trim(coalesce(p_customer_email, '')), ''), false)
    on conflict(phone) do nothing
    returning id into v_customer_id;

    if v_customer_id is null then
      select c.id into v_customer_id from public.customers c where c.phone = v_phone;
    end if;
  end if;

  insert into public.bookings(
    customer_id, service_id, barber_id, starts_at, ends_at,
    service_name_snapshot, price_thb_snapshot, duration_minutes_snapshot,
    status, source, payment_status
  )
  values (
    v_customer_id, v_service.id, p_barber_id, p_starts_at, v_end,
    v_service.name, v_service.price_thb, v_service.duration_minutes,
    'Checked In', 'Walk-in', 'Unpaid'
  )
  returning id, bookings.booking_code
  into v_booking_id, v_booking_code;
  v_queue_date := v_local_start::date;
  v_queue_number := null;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    case
      when private.is_owner() then 'owner_created_walkin_booking'
      when v_actor_role = 'manager' then 'manager_created_walkin_booking'
      else 'barber_created_walkin_booking'
    end,
    'booking',
    v_booking_id::text,
    jsonb_build_object(
      'customer_id', v_customer_id,
      'barber_id', p_barber_id,
      'queue_number', v_queue_number,
      'created_by_role', v_actor_role
    )
  );

  return query
  select v_booking_id, v_booking_code, v_queue_date, v_queue_number, p_barber_id, p_starts_at, v_end;
end;
$$;

revoke all on function public.create_owner_walkin_booking(text, text, text, uuid, timestamptz, uuid) from public, anon;
grant execute on function public.create_owner_walkin_booking(text, text, text, uuid, timestamptz, uuid) to authenticated;

create or replace function public.staff_delete_booking(
  p_booking_id uuid,
  p_reason text default null
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_booking public.bookings%rowtype;
  v_old_status text;
  v_reason text := coalesce(nullif(trim(p_reason), ''), 'Removed by shop staff');
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if not (
    private.is_owner()
    or (private.is_active_manager() and private.has_staff_permission('schedule.manage'))
  ) then
    raise exception 'Only the Owner or an authorized Manager can remove bookings' using errcode = '42501';
  end if;

  select b.* into v_booking
  from public.bookings b
  where b.id = p_booking_id
  for update;

  if not found then raise exception 'Booking not found' using errcode = 'P0002'; end if;
  if v_booking.deleted_at is not null then raise exception 'This booking has already been removed'; end if;
  if v_booking.status in ('Completed', 'No Show') then
    raise exception 'Completed or no-show bookings cannot be removed; retain them in the history';
  end if;

  if exists (
    select 1 from public.booking_payments bp
    where bp.booking_id = p_booking_id and bp.status = 'Submitted'
  ) then
    raise exception 'A submitted payment is awaiting review. Review it before removing this booking';
  end if;

  update public.bookings
  set status = 'Cancelled',
      cancelled_at = coalesce(cancelled_at, now()),
      cancelled_by = v_actor,
      cancellation_reason = v_reason,
      deleted_at = now(),
      deleted_by = v_actor,
      deletion_reason = v_reason,
      updated_at = now()
  where id = p_booking_id
  returning * into v_booking;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
  values (
    v_actor,
    'staff_booking_removed',
    'booking',
    p_booking_id::text,
    jsonb_build_object(
      'previous_status', v_booking.status,
      'payment_status', v_booking.payment_status,
      'barber_id', v_booking.barber_id,
      'handled_by', v_booking.handled_by,
      'reason', v_reason,
      'soft_delete', true
    )
  );

  return v_booking;
end;
$$;

revoke all on function public.staff_delete_booking(uuid, text) from public, anon;
grant execute on function public.staff_delete_booking(uuid, text) to authenticated;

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
  where b.deleted_at is null
  order by b.starts_at desc
  limit 1000;
end;
$$;

revoke all on function public.get_manager_booking_schedule() from public, anon;
grant execute on function public.get_manager_booking_schedule() to authenticated;

notify pgrst, 'reload schema';

-- Managers can maintain customer details for customers with bookings assigned to this shop's active Barbers.
-- Barbers retain their own assigned-customer scope; Owner retains full shop access.
create or replace function public.update_customer_staff_details(
  p_customer_id uuid,
  p_full_name text,
  p_phone text,
  p_notes text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
  v_is_owner boolean := private.is_owner();
  v_is_barber boolean := private.is_active_barber();
  v_is_manager boolean := private.is_active_manager() and private.has_staff_permission('schedule.manage');
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if not (v_is_owner or v_is_barber or v_is_manager) then
    raise exception 'Only active shop staff can edit customer details' using errcode = '42501';
  end if;
  if v_is_barber and not v_is_owner and not private.is_customer_assigned_to_current_barber(p_customer_id) then
    raise exception 'Barbers can only edit customers assigned to their bookings' using errcode = '42501';
  end if;
  if v_is_manager and not v_is_owner and not exists (
    select 1
    from public.bookings b
    join public.profiles assigned on assigned.id = b.barber_id
    where b.customer_id = p_customer_id
      and assigned.role = 'barber'
      and assigned.is_active = true
  ) then
    raise exception 'This customer is not part of the active Barber team' using errcode = '42501';
  end if;
  if nullif(trim(p_full_name), '') is null then
    raise exception 'Customer name is required';
  end if;
  if nullif(trim(p_phone), '') is null then
    raise exception 'Customer phone is required';
  end if;
  update public.customers
  set full_name = trim(p_full_name),
      phone = trim(p_phone),
      notes = nullif(trim(coalesce(p_notes, '')), ''),
      updated_at = now()
  where id = p_customer_id
  returning jsonb_build_object(
    'id', id,
    'full_name', full_name,
    'phone', phone,
    'notes', notes
  ) into v_result;
  if v_result is null then
    raise exception 'Customer not found or you do not have permission to edit this customer';
  end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    'staff_customer_details_updated',
    'customer',
    p_customer_id::text,
    jsonb_build_object('full_name_changed', true, 'phone_changed', true, 'notes_changed', true)
  );
  return v_result;
end;
$$;

revoke all on function public.update_customer_staff_details(uuid, text, text, text) from public, anon;
grant execute on function public.update_customer_staff_details(uuid, text, text, text) to authenticated;

-- Correctly preserve the pre-removal state in the audit record.
create or replace function public.staff_delete_booking(
  p_booking_id uuid,
  p_reason text default null
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_booking public.bookings%rowtype;
  v_old_status text;
  v_reason text := coalesce(nullif(trim(p_reason), ''), 'Removed by shop staff');
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if not (
    private.is_owner()
    or (private.is_active_manager() and private.has_staff_permission('schedule.manage'))
  ) then
    raise exception 'Only the Owner or an authorized Manager can remove bookings' using errcode = '42501';
  end if;
  select b.* into v_booking
  from public.bookings b
  where b.id = p_booking_id
  for update;
  if not found then raise exception 'Booking not found' using errcode = 'P0002'; end if;
  if v_booking.deleted_at is not null then raise exception 'This booking has already been removed'; end if;
  v_old_status := v_booking.status;
  if v_old_status in ('Completed', 'No Show') then
    raise exception 'Completed or no-show bookings cannot be removed; retain them in the history';
  end if;
  if exists (
    select 1 from public.booking_payments bp
    where bp.booking_id = p_booking_id and bp.status = 'Submitted'
  ) then
    raise exception 'A submitted payment is awaiting review. Review it before removing this booking';
  end if;
  update public.bookings
  set status = 'Cancelled',
      cancelled_at = coalesce(cancelled_at, now()),
      cancelled_by = v_actor,
      cancellation_reason = v_reason,
      deleted_at = now(),
      deleted_by = v_actor,
      deletion_reason = v_reason,
      updated_at = now()
  where id = p_booking_id
  returning * into v_booking;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
  values (
    v_actor,
    'staff_booking_removed',
    'booking',
    p_booking_id::text,
    jsonb_build_object(
      'previous_status', v_old_status,
      'new_status', v_booking.status,
      'payment_status', v_booking.payment_status,
      'barber_id', v_booking.barber_id,
      'handled_by', v_booking.handled_by,
      'reason', v_reason,
      'soft_delete', true
    )
  );
  return v_booking;
end;
$$;

-- Permit the checked soft-delete RPC to update its dedicated deletion metadata.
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
      'payment_received_by', 'payment_received_at', 'closed_by', 'closed_at', 'updated_by',
      'deleted_at', 'deleted_by', 'deletion_reason'
    ]) is distinct from
       (to_jsonb(old) - array[
      'status', 'is_late', 'checked_in_at', 'completed_at',
      'cancelled_at', 'cancelled_by', 'cancellation_reason', 'updated_at',
      'payment_status', 'handled_by', 'handled_at',
      'payment_received_by', 'payment_received_at', 'closed_by', 'closed_at', 'updated_by',
      'deleted_at', 'deleted_by', 'deletion_reason'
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

-- Extend the customer mutation guard for Manager support of the active Barber team.
create or replace function private.guard_customer_sensitive_updates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then return new; end if;
  if (select private.is_owner()) then return new; end if;

  if (select private.is_active_barber()) then
    if (to_jsonb(new) - array['full_name','phone','notes','updated_at'])
       is distinct from
       (to_jsonb(old) - array['full_name','phone','notes','updated_at']) then
      raise exception 'Barber may only edit customer name, phone and notes';
    end if;
    return new;
  end if;

  if (select private.is_active_manager())
     and (select private.has_staff_permission('schedule.manage'))
     and exists (
       select 1
       from public.bookings b
       join public.profiles assigned on assigned.id = b.barber_id
       where b.customer_id = old.id
         and assigned.role = 'barber'
         and assigned.is_active = true
     ) then
    if (to_jsonb(new) - array['full_name','phone','notes','updated_at'])
       is distinct from
       (to_jsonb(old) - array['full_name','phone','notes','updated_at']) then
      raise exception 'Manager may only edit customer name, phone and notes';
    end if;
    return new;
  end if;

  if old.auth_user_id = (select auth.uid()) then
    if (to_jsonb(new) - array['full_name','phone','email','updated_at'])
       is distinct from
       (to_jsonb(old) - array['full_name','phone','email','updated_at']) then
      raise exception 'Customers may only edit their own contact details';
    end if;
    return new;
  end if;

  raise exception 'Not authorized to update this customer';
end;
$$;
