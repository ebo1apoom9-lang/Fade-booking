-- FADE PromptPay Deposit workflow.
-- Apply after the existing booking/auth migrations.
-- Production configuration is intentionally disabled until an Owner sets payment_settings.

alter table public.bookings
  add column if not exists deposit_amount_thb integer not null default 0,
  add column if not exists payment_due_at timestamptz;

do $$
begin
  alter table public.bookings drop constraint if exists bookings_payment_status_check;
  alter table public.bookings drop constraint if exists bookings_status_check;
exception when undefined_table then
  null;
end $$;

alter table public.bookings
  add constraint bookings_payment_status_check
  check (payment_status in ('Unpaid','Submitted','Paid','Rejected','Expired','Refunded'));

alter table public.bookings
  add constraint bookings_status_check
  check (status in ('Pending','Confirmed','Checked In','In Progress','Completed','Cancelled','No Show'));

create index if not exists bookings_payment_due_at_idx
  on public.bookings(payment_due_at)
  where payment_due_at is not null and status = 'Pending';

create table if not exists public.payment_settings (
  id boolean primary key default true check (id = true),
  enabled boolean not null default false,
  promptpay_id text,
  deposit_amount_thb integer not null default 0 check (deposit_amount_thb >= 0),
  hold_minutes integer not null default 15 check (hold_minutes between 5 and 1440),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.payment_settings(id, enabled, deposit_amount_thb, hold_minutes)
values (true, false, 0, 15)
on conflict (id) do nothing;

create table if not exists public.booking_payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete restrict,
  amount_thb integer not null check (amount_thb > 0),
  method text not null default 'PromptPay' check (method in ('PromptPay','Manual')),
  status text not null default 'Submitted' check (status in ('Submitted','Approved','Rejected','Expired')),
  slip_path text,
  note text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists booking_payments_booking_idx
  on public.booking_payments(booking_id, created_at desc);
create index if not exists booking_payments_status_idx
  on public.booking_payments(status, submitted_at desc);
create unique index if not exists booking_payments_one_open_submission_idx
  on public.booking_payments(booking_id)
  where status = 'Submitted';

alter table public.payment_settings enable row level security;
alter table public.booking_payments enable row level security;

drop policy if exists payment_settings_owner_read on public.payment_settings;
create policy payment_settings_owner_read on public.payment_settings
  for select to authenticated using ((select private.is_owner()));

drop policy if exists payment_settings_owner_write on public.payment_settings;
create policy payment_settings_owner_write on public.payment_settings
  for all to authenticated
  using ((select private.is_owner()))
  with check ((select private.is_owner()));

drop policy if exists booking_payments_customer_read on public.booking_payments;
create policy booking_payments_customer_read on public.booking_payments
  for select to authenticated
  using (customer_id in (select c.id from public.customers c where c.auth_user_id = (select auth.uid())));

drop policy if exists booking_payments_owner_read on public.booking_payments;
create policy booking_payments_owner_read on public.booking_payments
  for select to authenticated using ((select private.is_owner()));

revoke all on table public.payment_settings from anon, authenticated;
grant select, insert, update, delete on table public.payment_settings to authenticated;
revoke all on table public.booking_payments from anon, authenticated;
grant select on table public.booking_payments to authenticated;

create or replace function private.set_booking_deposit_defaults()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_setting public.payment_settings%rowtype;
begin
  if new.source = 'Online' and new.payment_status = 'Unpaid' then
    select * into v_setting from public.payment_settings where id = true;
    if coalesce(v_setting.enabled, false) and coalesce(v_setting.deposit_amount_thb, 0) > 0 then
      new.deposit_amount_thb := v_setting.deposit_amount_thb;
      new.payment_due_at := now() + make_interval(mins => v_setting.hold_minutes);
    else
      new.deposit_amount_thb := 0;
      new.payment_due_at := null;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists bookings_set_deposit_defaults on public.bookings;
create trigger bookings_set_deposit_defaults
before insert on public.bookings
for each row execute function private.set_booking_deposit_defaults();

create or replace function public.get_booking_deposit(p_booking_id uuid)
returns table (
  booking_id uuid,
  booking_code text,
  payment_status text,
  booking_status text,
  deposit_amount_thb integer,
  payment_due_at timestamptz,
  promptpay_id text,
  hold_minutes integer,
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
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  return query
  select b.id, b.booking_code, b.payment_status, b.status, b.deposit_amount_thb,
         b.payment_due_at, s.promptpay_id, s.hold_minutes, s.enabled,
         p.id, p.status, p.slip_path, p.amount_thb, p.submitted_at
  from public.bookings b
  join public.customers c on c.id = b.customer_id
  cross join public.payment_settings s
  left join lateral (
    select bp.* from public.booking_payments bp
    where bp.booking_id = b.id
    order by bp.created_at desc
    limit 1
  ) p on true
  where b.id = p_booking_id
    and (c.auth_user_id = auth.uid() or (select private.is_owner()));
end;
$$;

create or replace function public.submit_booking_deposit_slip(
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
  v_payment public.booking_payments%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_slip_path is null or p_slip_path !~ ('^' || auth.uid()::text || '/' || p_booking_id::text || '/[A-Za-z0-9._-]+\.(jpg|jpeg|png)$') then
    raise exception 'Invalid slip path';
  end if;
  select b.* into v_booking from public.bookings b
  join public.customers c on c.id = b.customer_id and c.auth_user_id = auth.uid()
  where b.id = p_booking_id for update;
  if not found then raise exception 'Booking was not found'; end if;
  if v_booking.status <> 'Pending' then raise exception 'Booking is no longer pending'; end if;
  if v_booking.payment_due_at is null or v_booking.payment_due_at <= now() then raise exception 'Payment hold has expired'; end if;
  if p_amount_thb <> v_booking.deposit_amount_thb then raise exception 'Incorrect deposit amount'; end if;
  if exists (select 1 from public.booking_payments where booking_id = p_booking_id and status = 'Submitted') then
    raise exception 'A payment submission is already under review';
  end if;
  select * into v_customer from public.customers where id = v_booking.customer_id;
  insert into public.booking_payments(booking_id, customer_id, amount_thb, slip_path, status)
  values (p_booking_id, v_customer.id, p_amount_thb, p_slip_path, 'Submitted')
  returning * into v_payment;
  update public.bookings set payment_status = 'Submitted', updated_at = now() where id = p_booking_id;
  return v_payment;
end;
$$;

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
  v_status text;
begin
  if auth.uid() is null or not (select private.is_owner()) then raise exception 'Only the owner can review payments'; end if;
  if p_decision not in ('approve', 'reject') then raise exception 'Invalid payment decision'; end if;
  select * into v_payment from public.booking_payments where id = p_payment_id for update;
  if not found then raise exception 'Payment was not found'; end if;
  if v_payment.status <> 'Submitted' then raise exception 'Payment is no longer reviewable'; end if;
  v_status := case when p_decision = 'approve' then 'Approved' else 'Rejected' end;
  update public.booking_payments
    set status = v_status, note = nullif(trim(coalesce(p_note, '')), ''), reviewed_by = auth.uid(), reviewed_at = now()
    where id = p_payment_id
    returning * into v_payment;
  if p_decision = 'approve' then
    update public.bookings set payment_status = 'Paid', status = 'Confirmed', payment_due_at = null, updated_at = now() where id = v_payment.booking_id;
  else
    update public.bookings set payment_status = 'Rejected', updated_at = now() where id = v_payment.booking_id;
  end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'owner_reviewed_booking_payment', 'booking_payment', p_payment_id::text,
          jsonb_build_object('decision', p_decision, 'booking_id', v_payment.booking_id, 'note', p_note));
  return v_payment;
end;
$$;

create or replace function public.owner_record_manual_deposit(
  p_booking_id uuid,
  p_amount_thb integer,
  p_note text default null
)
returns public.booking_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_payment public.booking_payments%rowtype;
begin
  if auth.uid() is null or not (select private.is_owner()) then raise exception 'Only the owner can record a manual deposit'; end if;
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'Booking was not found'; end if;
  if p_amount_thb <= 0 or p_amount_thb <> v_booking.deposit_amount_thb then raise exception 'Incorrect deposit amount'; end if;
  insert into public.booking_payments(booking_id, customer_id, amount_thb, method, status, note, reviewed_by, reviewed_at)
  values (p_booking_id, v_booking.customer_id, p_amount_thb, 'Manual', 'Approved', nullif(trim(coalesce(p_note, '')), ''), auth.uid(), now())
  returning * into v_payment;
  update public.bookings set payment_status = 'Paid', status = 'Confirmed', payment_due_at = null, updated_at = now() where id = p_booking_id;
  return v_payment;
end;
$$;

create or replace function public.expire_unpaid_booking_holds()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  with expired as (
    update public.bookings
    set status = 'Cancelled', payment_status = 'Expired', cancelled_at = now(), cancellation_reason = 'Deposit hold expired', updated_at = now()
    where status = 'Pending' and payment_status in ('Unpaid', 'Rejected') and payment_due_at is not null and payment_due_at <= now()
    returning id
  )
  update public.booking_payments
  set status = 'Expired', note = coalesce(note || ' ', '') || 'Deposit hold expired', reviewed_at = now()
  where booking_id in (select id from expired) and status = 'Submitted';
  get diagnostics v_count = row_count;
  return coalesce(v_count, 0);
end;
$$;

revoke all on function public.get_booking_deposit(uuid) from public, anon;
revoke all on function public.submit_booking_deposit_slip(uuid, text, integer) from public, anon;
revoke all on function public.owner_review_booking_payment(uuid, text, text) from public, anon;
revoke all on function public.owner_record_manual_deposit(uuid, integer, text) from public, anon;
revoke all on function public.expire_unpaid_booking_holds() from public, anon;
grant execute on function public.get_booking_deposit(uuid) to authenticated;
grant execute on function public.submit_booking_deposit_slip(uuid, text, integer) to authenticated;
grant execute on function public.owner_review_booking_payment(uuid, text, text) to authenticated;
grant execute on function public.owner_record_manual_deposit(uuid, integer, text) to authenticated;
grant execute on function public.expire_unpaid_booking_holds() to service_role;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('payment-slips', 'payment-slips', false, 8388608, array['image/jpeg','image/png'])
on conflict (id) do update set public = false, file_size_limit = 8388608, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists payment_slips_customer_insert on storage.objects;
create policy payment_slips_customer_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'payment-slips'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (storage.foldername(name))[2] is not null
);

drop policy if exists payment_slips_customer_read on storage.objects;
create policy payment_slips_customer_read on storage.objects
for select to authenticated
using (
  bucket_id = 'payment-slips'
  and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_owner()))
);

drop policy if exists payment_slips_owner_delete on storage.objects;
create policy payment_slips_owner_delete on storage.objects
for delete to authenticated using (bucket_id = 'payment-slips' and (select private.is_owner()));

-- Optional scheduler. If pg_cron is enabled, keep exactly one job with this name.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    if not exists (select 1 from cron.job where jobname = 'expire-unpaid-booking-holds') then
      perform cron.schedule('expire-unpaid-booking-holds', '* * * * *', 'select public.expire_unpaid_booking_holds();');
    end if;
  end if;
exception when others then
  raise notice 'pg_cron was not configured automatically: %', sqlerrm;
end $$;
