-- Global admin role
-- Run in the Supabase SQL editor for project iwdpmehnkhmarinhdqtd.

-- ============ ROLES ============
do $$ begin
  create type public.app_role as enum ('admin', 'user');
exception when duplicate_object then null; end $$;

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;

alter table public.user_roles enable row level security;

drop policy if exists "user_roles_select_self" on public.user_roles;
create policy "user_roles_select_self" on public.user_roles for select to authenticated
  using (user_id = auth.uid());

create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

grant execute on function public.has_role(uuid, app_role) to authenticated;

-- Admins can view all roles
drop policy if exists "user_roles_select_admin" on public.user_roles;
create policy "user_roles_select_admin" on public.user_roles for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

-- ============ AUTO-GRANT ADMIN FOR info@uniqueidsg.com ============
create or replace function public.grant_admin_for_bootstrap_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email_confirmed_at is not null
     and lower(new.email) = 'info@uniqueidsg.com' then
    insert into public.user_roles (user_id, role)
    values (new.id, 'admin')
    on conflict (user_id, role) do nothing;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created_grant_admin on auth.users;
create trigger on_auth_user_created_grant_admin
  after insert on auth.users
  for each row execute function public.grant_admin_for_bootstrap_email();

drop trigger if exists on_auth_user_confirmed_grant_admin on auth.users;
create trigger on_auth_user_confirmed_grant_admin
  after update of email_confirmed_at on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.grant_admin_for_bootstrap_email();

-- Backfill if the user already exists and is confirmed
insert into public.user_roles (user_id, role)
select id, 'admin'::app_role from auth.users
  where lower(email) = 'info@uniqueidsg.com' and email_confirmed_at is not null
on conflict (user_id, role) do nothing;

-- ============ ADMIN RLS POLICIES ON ALL TABLES ============
-- Admins can do everything on every tenant table.

drop policy if exists "profiles_admin_all" on public.profiles;
create policy "profiles_admin_all" on public.profiles for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

drop policy if exists "companies_admin_all" on public.companies;
create policy "companies_admin_all" on public.companies for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

drop policy if exists "clients_admin_all" on public.clients;
create policy "clients_admin_all" on public.clients for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

drop policy if exists "invoices_admin_all" on public.invoices;
create policy "invoices_admin_all" on public.invoices for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

drop policy if exists "invoice_items_admin_all" on public.invoice_items;
create policy "invoice_items_admin_all" on public.invoice_items for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

drop policy if exists "payments_admin_all" on public.payments;
create policy "payments_admin_all" on public.payments for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

drop policy if exists "quotes_admin_all" on public.quotes;
create policy "quotes_admin_all" on public.quotes for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

drop policy if exists "quote_items_admin_all" on public.quote_items;
create policy "quote_items_admin_all" on public.quote_items for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

drop policy if exists "invseq_admin_all" on public.invoice_sequences;
create policy "invseq_admin_all" on public.invoice_sequences for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

drop policy if exists "qseq_admin_all" on public.quote_sequences;
create policy "qseq_admin_all" on public.quote_sequences for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

-- Admins may also read/write anyone's company assets in storage.
drop policy if exists "company_assets_admin_all" on storage.objects;
create policy "company_assets_admin_all" on storage.objects for all to authenticated
  using (bucket_id = 'company-assets' and public.has_role(auth.uid(), 'admin'))
  with check (bucket_id = 'company-assets' and public.has_role(auth.uid(), 'admin'));

-- Allow admins to bypass ownership check inside next_invoice/quote_number RPCs
create or replace function public.next_invoice_number(_company_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare n bigint; p text;
begin
  if not public.is_company_owner(_company_id) and not public.has_role(auth.uid(), 'admin') then
    raise exception 'forbidden';
  end if;
  select current_number + 1 into n from public.invoice_sequences where company_id = _company_id for update;
  if n is null then insert into public.invoice_sequences(company_id, current_number) values (_company_id, 1); n := 1;
  else update public.invoice_sequences set current_number = n where company_id = _company_id; end if;
  select invoice_prefix into p from public.companies where id = _company_id;
  return coalesce(p,'INV-') || lpad(n::text, 6, '0');
end $$;

create or replace function public.next_quote_number(_company_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare n bigint; p text;
begin
  if not public.is_company_owner(_company_id) and not public.has_role(auth.uid(), 'admin') then
    raise exception 'forbidden';
  end if;
  select current_number + 1 into n from public.quote_sequences where company_id = _company_id for update;
  if n is null then insert into public.quote_sequences(company_id, current_number) values (_company_id, 1); n := 1;
  else update public.quote_sequences set current_number = n where company_id = _company_id; end if;
  select quote_prefix into p from public.companies where id = _company_id;
  return coalesce(p,'QT-') || lpad(n::text, 6, '0');
end $$;
