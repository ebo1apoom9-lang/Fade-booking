-- Restrict Barber access to bookings and customer records assigned to that Barber.
-- Owner and Manager access paths remain unchanged.

drop policy if exists bookings_barber_read_team on public.bookings;
create policy bookings_barber_read_own
on public.bookings
for select
to authenticated
using (
  (select private.is_active_barber())
  and barber_id = (select auth.uid())
);

drop policy if exists customers_barber_update_team on public.customers;
create policy customers_barber_update_assigned
on public.customers
for update
to authenticated
using (
  (select private.is_customer_assigned_to_current_barber(id))
)
with check (
  (select private.is_customer_assigned_to_current_barber(id))
);
