-- Replace fixed booking deposits with full-service PromptPay payments.
-- Preserve all existing payment records and historical booking snapshots.

alter table public.bookings add column if not exists expired_at timestamptz;
alter table public.bookings drop constraint if exists bookings_status_check;
alter table public.bookings add constraint bookings_status_check check (status in ('Pending', 'Confirmed', 'Checked In', 'In Progress', 'Completed', 'Cancelled', 'Expired', 'No Show'));

alter table public.bookings add column if not exists payment_amount_thb integer;
update public.bookings set payment_amount_thb = price_thb_snapshot where payment_amount_thb is null;
alter table public.bookings alter column payment_amount_thb set default 0, alter column payment_amount_thb set not null;
alter table public.bookings drop constraint if exists bookings_payment_amount_thb_check;
alter table public.bookings add constraint bookings_payment_amount_thb_check check (payment_amount_thb >= 0);

drop trigger if exists bookings_set_deposit_defaults on public.bookings;
drop function if exists private.set_booking_deposit_defaults();

alter table public.payment_settings drop column if exists deposit_amount_thb, drop column if exists hold_minutes;

create or replace function private.set_booking_payment_defaults()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_setting public.payment_settings%rowtype;
begin
  new.payment_amount_thb := new.price_thb_snapshot;
  if new.source = 'Online' then
    select * into v_setting from public.payment_settings where id = true;
    if coalesce(v_setting.enabled, false) then
      if nullif(trim(coalesce(v_setting.promptpay_id, '')), '') is null then raise exception 'PromptPay is enabled but the PromptPay ID is not configured'; end if;
      if new.price_thb_snapshot <= 0 then raise exception 'The selected service does not have a payable price'; end if;
      new.status := 'Pending';
      new.payment_status := 'Unpaid';
      new.payment_due_at := now() + interval '15 minutes';
      new.deposit_amount_thb := 0;
    else
      new.status := 'Confirmed';
      new.payment_status := 'Unpaid';
      new.payment_due_at := null;
      new.deposit_amount_thb := 0;
    end if;
  end if;
  return new;
end;
$$;
create trigger bookings_set_payment_defaults before insert on public.bookings for each row execute function private.set_booking_payment_defaults();

create or replace function public.get_booking_payment(p_booking_id uuid)
returns table (booking_id uuid, booking_code text, payment_status text, booking_status text, payment_amount_thb integer, payment_due_at timestamptz, promptpay_id text, settings_enabled boolean, latest_payment_id uuid, latest_payment_status text, latest_slip_path text, latest_payment_amount_thb integer, latest_payment_submitted_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  return query
  select b.id, b.booking_code, b.payment_status, b.status,
    case when b.payment_due_at is not null and b.deposit_amount_thb > 0 then b.deposit_amount_thb else b.payment_amount_thb end,
    b.payment_due_at, s.promptpay_id,
    (b.deposit_amount_thb > 0 or b.payment_due_at is not null or p.id is not null),
    p.id, p.status, p.slip_path, p.amount_thb, p.submitted_at
  from public.bookings b
  join public.customers c on c.id = b.customer_id
  cross join public.payment_settings s
  left join lateral (select bp.* from public.booking_payments bp where bp.booking_id = b.id order by bp.created_at desc limit 1) p on true
  where b.id = p_booking_id and (c.auth_user_id = auth.uid() or (select private.is_owner()));
end;
$$;

create or replace function public.submit_booking_payment_slip(p_booking_id uuid, p_slip_path text, p_amount_thb integer)
returns public.booking_payments language plpgsql security definer set search_path = '' as $$
declare v_booking public.bookings%rowtype; v_customer public.customers%rowtype; v_setting public.payment_settings%rowtype; v_expected_amount integer; v_payment public.booking_payments%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_slip_path is null or p_slip_path !~ ('^' || auth.uid()::text || '/' || p_booking_id::text || '/[A-Za-z0-9._-]+\.(jpg|jpeg|png)$') then raise exception 'Invalid slip path'; end if;
  select b.* into v_booking from public.bookings b join public.customers c on c.id = b.customer_id and c.auth_user_id = auth.uid() where b.id = p_booking_id for update;
  if not found then raise exception 'Booking was not found'; end if;
  if v_booking.status <> 'Pending' then raise exception 'Booking is no longer awaiting PromptPay'; end if;
  if v_booking.payment_due_at is null or v_booking.payment_due_at <= now() then raise exception 'Payment hold has expired'; end if;
  select * into v_setting from public.payment_settings where id = true;
  if nullif(trim(coalesce(v_setting.promptpay_id, '')), '') is null then raise exception 'PromptPay ID is not configured for this pending payment'; end if;
  v_expected_amount := case when v_booking.deposit_amount_thb > 0 then v_booking.deposit_amount_thb else v_booking.payment_amount_thb end;
  if p_amount_thb is null or p_amount_thb <> v_expected_amount then raise exception 'Incorrect full-service payment amount'; end if;
  if exists (select 1 from public.booking_payments where booking_id = p_booking_id and status = 'Submitted') then raise exception 'A payment submission is already under review'; end if;
  select * into v_customer from public.customers where id = v_booking.customer_id;
  insert into public.booking_payments(booking_id, customer_id, amount_thb, slip_path, status) values (p_booking_id, v_customer.id, p_amount_thb, p_slip_path, 'Submitted') returning * into v_payment;
  update public.bookings set payment_status = 'Submitted', updated_at = now() where id = p_booking_id;
  return v_payment;
end;
$$;

create or replace function public.owner_review_booking_payment(p_payment_id uuid, p_decision text, p_note text default null)
returns public.booking_payments language plpgsql security definer set search_path = '' as $$
declare v_payment public.booking_payments%rowtype; v_booking public.bookings%rowtype; v_status text;
begin
  if auth.uid() is null or not (select private.is_owner()) then raise exception 'Only the owner can review payments'; end if;
  if p_decision not in ('approve', 'reject') then raise exception 'Invalid payment decision'; end if;
  select * into v_payment from public.booking_payments where id = p_payment_id for update;
  if not found then raise exception 'Payment was not found'; end if;
  if v_payment.status <> 'Submitted' then raise exception 'Payment is no longer reviewable'; end if;
  select * into v_booking from public.bookings where id = v_payment.booking_id for update;
  if not found or v_booking.status <> 'Pending' or v_booking.payment_status <> 'Submitted' then raise exception 'Booking is no longer awaiting payment review'; end if;
  v_status := case when p_decision = 'approve' then 'Approved' else 'Rejected' end;
  update public.booking_payments set status = v_status, note = nullif(trim(coalesce(p_note, '')), ''), reviewed_by = auth.uid(), reviewed_at = now() where id = p_payment_id returning * into v_payment;
  if p_decision = 'approve' then
    update public.bookings set payment_status = 'Paid', status = 'Confirmed', payment_due_at = null, updated_at = now() where id = v_payment.booking_id;
  else
    update public.bookings set payment_status = 'Rejected', updated_at = now() where id = v_payment.booking_id;
  end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, details) values (auth.uid(), 'owner_reviewed_booking_payment', 'booking_payment', p_payment_id::text, jsonb_build_object('decision', p_decision, 'booking_id', v_payment.booking_id, 'note', p_note));
  return v_payment;
end;
$$;

create or replace function public.expire_unpaid_booking_holds()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  -- Expire only unpaid or rejected pending bookings. Submitted slips remain
  -- pending and reviewable. Never rewrite booking payment status or payment rows.
  with expired_bookings as (
    update public.bookings
    set status = 'Expired',
        expired_at = coalesce(expired_at, now()),
        updated_at = now()
    where status = 'Pending'
      and payment_status in ('Unpaid', 'Rejected')
      and payment_due_at is not null
      and payment_due_at <= now()
    returning id
  )
  select count(*)::integer into v_count from expired_bookings;

  return coalesce(v_count, 0);
end;
$$;

revoke all on function public.get_booking_payment(uuid) from public, anon;
revoke all on function public.submit_booking_payment_slip(uuid, text, integer) from public, anon;
revoke all on function public.owner_review_booking_payment(uuid, text, text) from public, anon;
revoke all on function public.expire_unpaid_booking_holds() from public, anon;
grant execute on function public.get_booking_payment(uuid) to authenticated;
grant execute on function public.submit_booking_payment_slip(uuid, text, integer) to authenticated;
grant execute on function public.owner_review_booking_payment(uuid, text, text) to authenticated;
grant execute on function public.expire_unpaid_booking_holds() to service_role;

drop function if exists public.get_booking_deposit(uuid);
drop function if exists public.submit_booking_deposit_slip(uuid, text, integer);
drop function if exists public.owner_record_manual_deposit(uuid, integer, text);

do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') and not exists (select 1 from cron.job where jobname = 'expire-unpaid-booking-holds') then
    perform cron.schedule('expire-unpaid-booking-holds', '* * * * *', 'select public.expire_unpaid_booking_holds();');
  end if;
exception when others then raise notice 'pg_cron was not configured automatically: %', sqlerrm;
end $$;