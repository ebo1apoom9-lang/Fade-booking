-- Allow authenticated users to query the private membership table only through
-- an owner-scoped RLS policy. This supports the owner policy on
-- public.staff_permissions without exposing tenant memberships to staff/customers.

GRANT SELECT ON TABLE private.tenant_memberships TO authenticated;

DROP POLICY IF EXISTS tenant_memberships_owner_read_current_tenant
  ON private.tenant_memberships;

CREATE POLICY tenant_memberships_owner_read_current_tenant
  ON private.tenant_memberships
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_owner())
    AND tenant_id = (SELECT private.resolve_owner_tenant(NULL::uuid))
  );
