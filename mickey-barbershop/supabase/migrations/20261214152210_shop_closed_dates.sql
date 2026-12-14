-- Replace recurring shop-closure weekdays with explicit calendar dates.
create table if not exists public.shop_closed_dates (
  closed_date date primary key,
  created_at timestamptz not null default now()
);

alter table public.shop_closed_dates enable row level security;

drop policy if exists shop_closed_dates_read_authenticated on public.shop_closed_dates;
create policy shop_closed_dates_read_authenticated
  on public.shop_closed_dates
  for select to authenticated
  using (true);

drop policy if exists shop_closed_dates_owner_manage on public.shop_closed_dates;
create policy shop_closed_dates_owner_manage
  on public.shop_closed_dates
  for all to authenticated
  using (private.is_owner())
  with check (private.is_owner());

grant select, insert, update, delete on public.shop_closed_dates to authenticated;

-- The former weekly shop-closure setting is no longer used.
delete from public.shop_weekly_closed_days;

create or replace function private.prevent_booking_on_shop_closed_date()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_local_date date;
begin
  if new.starts_at is null then
    return new;
  end if;

  v_local_date := (new.starts_at at time zone 'Asia/Bangkok')::date;

  if exists (
    select 1
    from public.shop_closed_dates d
    where d.closed_date = v_local_date
  ) then
    raise exception 'The shop is closed on the selected date';
  end if;

  return new;
end;
$function$;

revoke all on function private.prevent_booking_on_shop_closed_date() from public;
revoke all on function private.prevent_booking_on_shop_closed_date() from anon;
revoke all on function private.prevent_booking_on_shop_closed_date() from authenticated;

drop trigger if exists prevent_booking_on_shop_closed_date on public.bookings;
create trigger prevent_booking_on_shop_closed_date
before insert or update of starts_at on public.bookings
for each row
execute function private.prevent_booking_on_shop_closed_date();
