-- Register the first implemented provider adapter.
-- This adapter is sandbox-only and supports connection testing in this release.
update public.payment_provider_catalog
set adapter_key = 'opn',
    adapter_version = '1.0.0',
    supported_operations = array['connection_test'],
    adapter_ready = true,
    directory_status = 'available'
where provider_id = 'opn';

comment on column public.payment_provider_catalog.adapter_ready is
  'True only when a server-side adapter implementation is registered; does not mean merchant credentials are configured or payments are enabled.';
