-- Enforce booking ownership at the database boundary when a Barber closes a job.
-- Owner and Managers with schedule.manage retain supervisory close authority.
create or replace function private.enforce_booking_closer_ownership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'Completed' and old.status is distinct from 'Completed'
     and (select private.is_active_barber())
     and not (select private.is_owner())
     and not ((select private.is_active_manager()) and (select private.has_staff_permission('schedule.manage'))) then
    if coalesce(old.handled_by, old.barber_id) is distinct from auth.uid() then
      raise exception 'Only the assigned barber or the current handling barber can close this booking'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.enforce_booking_closer_ownership() from public, anon, authenticated;
drop trigger if exists bookings_enforce_closer_ownership on public.bookings;
create trigger bookings_enforce_closer_ownership
before update of status on public.bookings
for each row execute function private.enforce_booking_closer_ownership();

notify pgrst, 'reload schema';
