-- Harden role-based access to bookings, customers, and barber directory.
-- This migration records the security hardening already applied to the live project.

alter table public.profiles
  add column if not exists avatar_url text;

create table if not exists public.barber_directory (
  id uuid primary key references public.profiles(id) on delete cascade,
  full_name text not null,
  avatar_url text,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.barber_directory enable row level security;
drop policy if exists barber_directory_authenticated_read on public.barber_directory;
create policy barber_directory_authenticated_read
  on public.barber_directory for select to authenticated
  using (is_active = true);
revoke all on public.barber_directory from anon, authenticated;
grant select on public.barber_directory to authenticated;

create or replace function private.sync_barber_directory()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.barber_directory where id = old.id;
    return old;
  end if;
  if new.role = 'barber' and new.is_active = true then
    insert into public.barber_directory(id, full_name, avatar_url, is_active, updated_at)
    values (new.id, new.full_name, new.avatar_url, true, now())
    on conflict (id) do update
      set full_name = excluded.full_name,
          avatar_url = excluded.avatar_url,
          is_active = true,
          updated_at = now();
  else
    delete from public.barber_directory where id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function private.sync_barber_directory() from public, anon, authenticated;
drop trigger if exists profiles_sync_barber_directory on public.profiles;
create trigger profiles_sync_barber_directory
after insert or update of role, is_active, full_name, avatar_url or delete
on public.profiles for each row execute function private.sync_barber_directory();

insert into public.barber_directory(id, full_name, avatar_url, is_active, updated_at)
select id, full_name, avatar_url, true, now()
from public.profiles where role = 'barber' and is_active = true
on conflict (id) do update
set full_name = excluded.full_name, avatar_url = excluded.avatar_url,
    is_active = true, updated_at = now();
delete from public.barber_directory d
where not exists (select 1 from public.profiles p
                  where p.id = d.id and p.role = 'barber' and p.is_active = true);

create or replace view public.active_barbers
with (security_invoker = true)
as select id, full_name, avatar_url
   from public.barber_directory where is_active = true;
grant select on public.active_barbers to authenticated;

drop policy if exists profiles_read_active_barber_directory on public.profiles;
drop policy if exists profiles_read_staff on public.profiles;
create policy profiles_read_staff on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or (select private.is_owner())
  or ((select private.is_active_barber()) and role = 'barber' and is_active = true)
);

drop policy if exists bookings_barber_insert_team on public.bookings;
drop policy if exists customers_barber_insert_team on public.customers;

create or replace function private.guard_booking_sensitive_updates()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if (select private.is_owner()) then return new; end if;
  if (select private.is_active_barber()) then
    if (to_jsonb(new) - array['status','is_late','checked_in_at','completed_at','cancelled_at','cancelled_by','cancellation_reason','updated_at'])
       is distinct from
       (to_jsonb(old) - array['status','is_late','checked_in_at','completed_at','cancelled_at','cancelled_by','cancellation_reason','updated_at']) then
      raise exception 'Barber cannot change booking ownership, assignment, price, payment, source or internal fields';
    end if;
    return new;
  end if;
  if (to_jsonb(new) - array['status','cancelled_at','cancelled_by','cancellation_reason','updated_at'])
     is distinct from
     (to_jsonb(old) - array['status','cancelled_at','cancelled_by','cancellation_reason','updated_at']) then
    raise exception 'Only the booking owner or shop staff may change this booking';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_booking_sensitive_updates() from public, anon, authenticated;
drop trigger if exists bookings_guard_sensitive_updates on public.bookings;
create trigger bookings_guard_sensitive_updates before update on public.bookings
for each row execute function private.guard_booking_sensitive_updates();

create or replace function private.guard_customer_sensitive_updates()
returns trigger language plpgsql security definer set search_path = '' as $$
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
revoke all on function private.guard_customer_sensitive_updates() from public, anon, authenticated;
drop trigger if exists customers_guard_sensitive_updates on public.customers;
create trigger customers_guard_sensitive_updates before update on public.customers
for each row execute function private.guard_customer_sensitive_updates();

revoke all on table public.profiles, public.customers, public.bookings from anon;
grant update on table public.customers to authenticated;
drop policy if exists customers_customer_update_own on public.customers;
create policy customers_customer_update_own on public.customers for update to authenticated
using (auth_user_id = (select auth.uid()))
with check (auth_user_id = (select auth.uid()));
