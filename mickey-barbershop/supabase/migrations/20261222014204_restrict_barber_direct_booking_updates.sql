-- Remove broad direct UPDATE access for Barbers on bookings.
-- Staff booking state/payment changes must go through the checked workflow RPC,
-- which enforces transitions, handler ownership, and actor audit attribution.
DROP POLICY IF EXISTS bookings_barber_update_team
  ON public.bookings;

