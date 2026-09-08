-- App-wide settings (admin controlled)
-- Run in the Supabase SQL editor.

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

grant select on public.app_settings to anon, authenticated;
grant all on public.app_settings to service_role;

alter table public.app_settings enable row level security;

drop policy if exists "app_settings_read_all" on public.app_settings;
create policy "app_settings_read_all" on public.app_settings for select
  to anon, authenticated using (true);

drop policy if exists "app_settings_admin_write" on public.app_settings;
create policy "app_settings_admin_write" on public.app_settings for all
  to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- Seed: signup disabled by default
insert into public.app_settings (key, value) values ('signup_enabled', 'false'::jsonb)
  on conflict (key) do nothing;
