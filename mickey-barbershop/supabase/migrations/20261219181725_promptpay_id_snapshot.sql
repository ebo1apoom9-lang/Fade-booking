-- Snapshot the PromptPay recipient on each online booking.
-- Existing active payment holds retain the PromptPay ID currently used by their QR.

alter table public.bookings
  add column if not exists promptpay_id_snapshot text;

update public.bookings b
set promptpay_id_snapshot = nullif(trim(s.promptpay_id), '')
from public.payment_settings s
where s.id = true
  and b.promptpay_id_snapshot is null
  and b.source = 'Online'
  and b.status = 'Pending'
  and b.payment_due_at is not null;

create or replace function private.set_booking_payment_defaults()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_setting public.payment_settings%rowtype;
begin
  new.payment_amount_thb := new.price_thb_snapshot;
  new.promptpay_id_snapshot := null;

  if new.source = 'Online' then
    select * into v_setting
    from public.payment_settings
    where id = true;

    if coalesce(v_setting.enabled, false) then
      if nullif(trim(coalesce(v_setting.promptpay_id, '')), '') is null then
        raise exception 'PromptPay is enabled but the PromptPay ID is not configured';
      end if;
      if new.price_thb_snapshot <= 0 then
        raise exception 'The selected service does not have a payable price';
      end if;

      new.promptpay_id_snapshot := nullif(trim(v_setting.promptpay_id), '');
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

create or replace function public.get_booking_payment(p_booking_id uuid)
returns table (
  booking_id uuid,
  booking_code text,
  payment_status text,
  booking_status text,
  payment_amount_thb integer,
  payment_due_at timestamptz,
  promptpay_id text,
  settings_enabled boolean,
  latest_payment_id uuid,
  latest_payment_status text,
  latest_slip_path text,
  latest_payment_amount_thb integer,
  latest_payment_submitted_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  return query
  select
    b.id,
    b.booking_code,
    b.payment_status,
    b.status,
    case
      when b.payment_due_at is not null and b.deposit_amount_thb > 0
        then b.deposit_amount_thb
      else b.payment_amount_thb
    end,
    b.payment_due_at,
    coalesce(b.promptpay_id_snapshot, s.promptpay_id),
    (
      b.promptpay_id_snapshot is not null
      or b.deposit_amount_thb > 0
      or b.payment_due_at is not null
      or p.id is not null
    ),
    p.id,
    p.status,
    p.slip_path,
    p.amount_thb,
    p.submitted_at
  from public.bookings b
  join public.customers c on c.id = b.customer_id
  cross join public.payment_settings s
  left join lateral (
    select bp.*
    from public.booking_payments bp
    where bp.booking_id = b.id
    order by bp.created_at desc
    limit 1
  ) p on true
  where b.id = p_booking_id
    and (
      c.auth_user_id = auth.uid()
      or (select private.is_owner())
    );
end;
$$;

create or replace function public.submit_booking_payment_slip(
  p_booking_id uuid,
  p_slip_path text,
  p_amount_thb integer
)
returns public.booking_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_customer public.customers%rowtype;
  v_setting public.payment_settings%rowtype;
  v_expected_amount integer;
  v_payment public.booking_payments%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if p_slip_path is null
    or p_slip_path !~ ('^' || auth.uid()::text || '/' || p_booking_id::text || '/[A-Za-z0-9._-]+\.(jpg|jpeg|png)$') then
    raise exception 'Invalid slip path';
  end if;

  select b.* into v_booking
  from public.bookings b
  join public.customers c
    on c.id = b.customer_id
   and c.auth_user_id = auth.uid()
  where b.id = p_booking_id
  for update;

  if not found then
    raise exception 'Booking was not found';
  end if;
  if v_booking.status <> 'Pending' then
    raise exception 'Booking is no longer awaiting PromptPay';
  end if;
  if v_booking.payment_due_at is null or v_booking.payment_due_at <= now() then
    raise exception 'Payment hold has expired';
  end if;

  select * into v_setting
  from public.payment_settings
  where id = true;

  if nullif(trim(coalesce(v_booking.promptpay_id_snapshot, v_setting.promptpay_id, '')), '') is null then
    raise exception 'PromptPay ID is not configured for this pending payment';
  end if;

  v_expected_amount := case
    when v_booking.deposit_amount_thb > 0 then v_booking.deposit_amount_thb
    else v_booking.payment_amount_thb
  end;

  if p_amount_thb is null or p_amount_thb <> v_expected_amount then
    raise exception 'Incorrect full-service payment amount';
  end if;

  if exists (
    select 1
    from public.booking_payments
    where booking_id = p_booking_id
      and status = 'Submitted'
  ) then
    raise exception 'A payment submission is already under review';
  end if;

  select * into v_customer
  from public.customers
  where id = v_booking.customer_id;

  insert into public.booking_payments (
    booking_id,
    customer_id,
    amount_thb,
    slip_path,
    status
  )
  values (
    p_booking_id,
    v_customer.id,
    p_amount_thb,
    p_slip_path,
    'Submitted'
  )
  returning * into v_payment;

  update public.bookings
  set payment_status = 'Submitted',
      updated_at = now()
  where id = p_booking_id;

  return v_payment;
end;
$$;

revoke all on function public.get_booking_payment(uuid) from public, anon;
revoke all on function public.submit_booking_payment_slip(uuid, text, integer) from public, anon;
grant execute on function public.get_booking_payment(uuid) to authenticated;
grant execute on function public.submit_booking_payment_slip(uuid, text, integer) to authenticated;
