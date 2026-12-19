-- Phase 1: owner-managed service details and shared add-ons.
-- Existing services and booking snapshots remain intact.

alter table public.services
  add column if not exists service_highlights text[] not null default '{}',
  add column if not exists service_steps text[] not null default '{}',
  add column if not exists products_used text[] not null default '{}',
  add column if not exists service_image_url text;

create table if not exists public.global_addons (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  price_thb integer not null default 0 check (price_thb >= 0),
  duration_minutes integer not null default 0 check (duration_minutes >= 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.service_global_addons (
  service_id uuid not null references public.services(id) on delete cascade,
  addon_id uuid not null references public.global_addons(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (service_id, addon_id)
);

alter table public.global_addons enable row level security;
alter table public.service_global_addons enable row level security;

revoke all on public.global_addons from anon, authenticated;
grant select on public.global_addons to anon;
grant select, insert, update, delete on public.global_addons to authenticated;

revoke all on public.service_global_addons from anon, authenticated;
grant select on public.service_global_addons to anon, authenticated;
grant insert, update, delete on public.service_global_addons to authenticated;

drop policy if exists global_addons_read_active on public.global_addons;
create policy global_addons_read_active
  on public.global_addons for select to anon, authenticated
  using (is_active = true);

drop policy if exists global_addons_owner_manage on public.global_addons;
create policy global_addons_owner_manage
  on public.global_addons for all to authenticated
  using ((select private.is_owner()))
  with check ((select private.is_owner()));

drop policy if exists service_global_addons_read_available on public.service_global_addons;
create policy service_global_addons_read_available
  on public.service_global_addons for select to anon, authenticated
  using (
    exists (
      select 1 from public.services s
      join public.global_addons a on a.id = service_global_addons.addon_id
      where s.id = service_global_addons.service_id
        and s.is_active = true
        and a.is_active = true
    )
  );

drop policy if exists service_global_addons_owner_manage on public.service_global_addons;
create policy service_global_addons_owner_manage
  on public.service_global_addons for all to authenticated
  using ((select private.is_owner()))
  with check ((select private.is_owner()));

create index if not exists service_global_addons_addon_idx
  on public.service_global_addons(addon_id);

-- Seed the Hot Shave ritual details supplied for the FADE service experience.
update public.services
set
  service_highlights = array[
    'Traditional hot-towel preparation',
    'Classic shaving foam ritual',
    'Refreshing cold-towel finish'
  ],
  service_steps = array[
    'เตรียมผิวด้วยผ้าร้อน เพื่อช่วยให้เส้นขนนุ่มและโกนได้ง่ายขึ้น',
    'ลงผลิตภัณฑ์ Pre-shave เช่น Proraso',
    'ตีและลงโฟมโกนหนวดแบบดั้งเดิมด้วยแปรงโกนหนวด',
    'โกนหนวดอย่างประณีตและเก็บรายละเอียด',
    'ปิดท้ายด้วยผ้าเย็นเพื่อความสดชื่น'
  ],
  products_used = array[
    'Proraso Pre-shave',
    'Traditional shaving foam'
  ],
  updated_at = now()
where lower(name) like '%hot shave%';
