-- Restrict Barber time-block mutations to the assigned Barber.
-- Team-wide read access and Owner/Manager schedule permissions remain unchanged.
DROP POLICY IF EXISTS active_barbers_manage_all_time_blocks
  ON public.barber_time_blocks;
