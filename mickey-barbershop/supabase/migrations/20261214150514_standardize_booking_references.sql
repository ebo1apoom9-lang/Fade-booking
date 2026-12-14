-- Standardize customer-facing booking references and enforce immutability.
-- Format: FB-YYMMDD-XXXXXX (date in Asia/Bangkok, random non-sequential suffix).

-- The previous column default generated a short code. Let the trigger own generation.
alter table public.bookings
  alter column booking_code drop default;

create or replace function private.assign_booking_reference()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    -- A booking reference never changes after creation.
    new.booking_code := old.booking_code;
    return new;
  end if;

  -- Always replace any caller-supplied value on insert.
  new.booking_code := 'FB-' ||
    to_char(new.starts_at at time zone 'Asia/Bangkok', 'YYMMDD') ||
    '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  return new;
end;
$$;

-- Backfill all existing bookings with the new readable format.
do $$
declare
  v_booking record;
  v_candidate text;
begin
  for v_booking in
    select id, starts_at
    from public.bookings
    order by created_at, id
  loop
    loop
      v_candidate := 'FB-' ||
        to_char(v_booking.starts_at at time zone 'Asia/Bangkok', 'YYMMDD') ||
        '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

      exit when not exists (
        select 1 from public.bookings b
        where b.booking_code = v_candidate
          and b.id <> v_booking.id
      );
    end loop;

    update public.bookings
    set booking_code = v_candidate
    where id = v_booking.id;
  end loop;
end;
$$;

drop trigger if exists bookings_assign_booking_reference on public.bookings;
create trigger bookings_assign_booking_reference
before insert or update of booking_code on public.bookings
for each row execute function private.assign_booking_reference();

revoke all on function private.assign_booking_reference() from public, anon, authenticated;
