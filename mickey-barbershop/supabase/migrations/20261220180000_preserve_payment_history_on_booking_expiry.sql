-- Keep booking lifecycle separate from payment review history.
-- Expire unpaid, submitted, and rejected pending bookings when the hold ends.
-- Never rewrite payment rows or the booking payment outcome during expiry.

alter table public.bookings
  add column if not exists expired_at timestamptz;

alter table public.bookings
  drop constraint if exists bookings_status_check;

alter table public.bookings
  add constraint bookings_status_check
  check (status in (
    'Pending', 'Confirmed', 'Checked In', 'In Progress',
    'Completed', 'Cancelled', 'Expired', 'No Show'
  ));

create index if not exists bookings_expired_at_idx
  on public.bookings(expired_at)
  where status = 'Expired';

create or replace function public.expire_unpaid_booking_holds()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  with expired_bookings as (
    update public.bookings
    set
      status = 'Expired',
      expired_at = coalesce(expired_at, now()),
      updated_at = now()
    where status = 'Pending'
      and payment_status in ('Unpaid', 'Submitted', 'Rejected')
      and payment_due_at is not null
      and payment_due_at <= now()
    returning id
  )
  select count(*)::integer into v_count
  from expired_bookings;

  return coalesce(v_count, 0);
end;
$$;

-- Allow the owner to finish reviewing a submitted slip after its booking hold
-- expires. Approval updates payment history but never resurrects an Expired booking.
create or replace function public.owner_review_booking_payment(
  p_payment_id uuid,
  p_decision text,
  p_note text default null
)
returns public.booking_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.booking_payments%rowtype;
  v_booking public.bookings%rowtype;
  v_status text;
begin
  if auth.uid() is null or not (select private.is_owner()) then
    raise exception 'Only the owner can review payments';
  end if;
  if p_decision not in ('approve', 'reject') then
    raise exception 'Invalid payment decision';
  end if;

  select * into v_payment
  from public.booking_payments
  where id = p_payment_id
  for update;
  if not found then raise exception 'Payment was not found'; end if;
  if v_payment.status <> 'Submitted' then
    raise exception 'Payment is no longer reviewable';
  end if;

  select * into v_booking
  from public.bookings
  where id = v_payment.booking_id
  for update;
  if not found
    or v_booking.status not in ('Pending', 'Expired')
    or v_booking.payment_status <> 'Submitted' then
    raise exception 'Booking is no longer awaiting payment review';
  end if;

  v_status := case when p_decision = 'approve' then 'Approved' else 'Rejected' end;

  update public.booking_payments
  set
    status = v_status,
    note = nullif(trim(coalesce(p_note, '')), ''),
    reviewed_by = auth.uid(),
    reviewed_at = now()
  where id = p_payment_id
  returning * into v_payment;

  perform pg_catalog.set_config('mickey.promptpay_transition', '1', true);

  if p_decision = 'approve' then
    update public.bookings
    set
      payment_status = 'Paid',
      status = case when status = 'Pending' then 'Confirmed' else status end,
      payment_due_at = case when status = 'Pending' then null else payment_due_at end,
      updated_at = now()
    where id = v_payment.booking_id;
  else
    update public.bookings
    set payment_status = 'Rejected', updated_at = now()
    where id = v_payment.booking_id;
  end if;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    'owner_reviewed_booking_payment',
    'booking_payment',
    p_payment_id::text,
    jsonb_build_object(
      'decision', p_decision,
      'booking_id', v_payment.booking_id,
      'booking_status', v_booking.status,
      'note', p_note
    )
  );

  return v_payment;
end;
$$;

revoke all on function public.expire_unpaid_booking_holds() from public, anon;
grant execute on function public.expire_unpaid_booking_holds() to service_role;
revoke all on function public.owner_review_booking_payment(uuid, text, text) from public, anon;
grant execute on function public.owner_review_booking_payment(uuid, text, text) to authenticated;
