-- Multi-Company Invoice & Quotation Management System
-- Run in the Supabase SQL editor for project iwdpmehnkhmarinhdqtd.

create extension if not exists "pgcrypto";

-- ============ PROFILES ============
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  avatar_url text,
  created_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select to authenticated using (id = auth.uid());
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check (id = auth.uid());

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.email))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ COMPANIES ============
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  company_name text not null,
  uen text, email text, phone text, address text, postal_code text,
  invoice_prefix text not null default 'INV-',
  quote_prefix text not null default 'QT-',
  currency_code text not null default 'SGD',
  currency_symbol text not null default '$',
  symbol_position text not null default 'before' check (symbol_position in ('before','after')),
  bank_details text, terms_conditions text, delivery_details text,
  logo_url text, signature_url text, seal_url text,
  pdf_template text not null default 'classic',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists companies_user_id_idx on public.companies(user_id);
grant select, insert, update, delete on public.companies to authenticated;
grant all on public.companies to service_role;
alter table public.companies enable row level security;
drop policy if exists "companies_all_own" on public.companies;
create policy "companies_all_own" on public.companies for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.is_company_owner(_company_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.companies where id = _company_id and user_id = auth.uid());
$$;

-- ============ CLIENTS ============
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  client_name text not null,
  contact_person text, email text, phone text, address text, postal_code text,
  notes text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists clients_company_id_idx on public.clients(company_id);
grant select, insert, update, delete on public.clients to authenticated;
grant all on public.clients to service_role;
alter table public.clients enable row level security;
drop policy if exists "clients_all_owner" on public.clients;
create policy "clients_all_owner" on public.clients for all to authenticated
  using (public.is_company_owner(company_id)) with check (public.is_company_owner(company_id));

-- ============ SEQUENCES ============
create table if not exists public.invoice_sequences (
  company_id uuid primary key references public.companies(id) on delete cascade,
  current_number bigint not null default 0
);
grant select, insert, update on public.invoice_sequences to authenticated;
grant all on public.invoice_sequences to service_role;
alter table public.invoice_sequences enable row level security;
drop policy if exists "invseq_owner" on public.invoice_sequences;
create policy "invseq_owner" on public.invoice_sequences for all to authenticated
  using (public.is_company_owner(company_id)) with check (public.is_company_owner(company_id));

create table if not exists public.quote_sequences (
  company_id uuid primary key references public.companies(id) on delete cascade,
  current_number bigint not null default 0
);
grant select, insert, update on public.quote_sequences to authenticated;
grant all on public.quote_sequences to service_role;
alter table public.quote_sequences enable row level security;
drop policy if exists "qseq_owner" on public.quote_sequences;
create policy "qseq_owner" on public.quote_sequences for all to authenticated
  using (public.is_company_owner(company_id)) with check (public.is_company_owner(company_id));

create or replace function public.handle_new_company()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.invoice_sequences(company_id, current_number) values (new.id, 0)
    on conflict (company_id) do nothing;
  insert into public.quote_sequences(company_id, current_number) values (new.id, 0)
    on conflict (company_id) do nothing;
  return new;
end $$;

drop trigger if exists on_company_created on public.companies;
create trigger on_company_created after insert on public.companies
  for each row execute function public.handle_new_company();

create or replace function public.next_invoice_number(_company_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare n bigint; p text;
begin
  if not public.is_company_owner(_company_id) then raise exception 'forbidden'; end if;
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
  if not public.is_company_owner(_company_id) then raise exception 'forbidden'; end if;
  select current_number + 1 into n from public.quote_sequences where company_id = _company_id for update;
  if n is null then insert into public.quote_sequences(company_id, current_number) values (_company_id, 1); n := 1;
  else update public.quote_sequences set current_number = n where company_id = _company_id; end if;
  select quote_prefix into p from public.companies where id = _company_id;
  return coalesce(p,'QT-') || lpad(n::text, 6, '0');
end $$;

grant execute on function public.next_invoice_number(uuid) to authenticated;
grant execute on function public.next_quote_number(uuid) to authenticated;

-- ============ INVOICES ============
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete restrict,
  invoice_number text not null,
  invoice_date date not null default current_date,
  due_date date,
  status text not null default 'Draft' check (status in ('Draft','Sent','Partial','Paid','Overdue','Cancelled')),
  currency text not null default 'SGD',
  subject text,
  contact_person text,
  project_location text,
  subtotal numeric(14,2) not null default 0,
  discount numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  paid_amount numeric(14,2) not null default 0,
  balance_due numeric(14,2) not null default 0,
  notes text, terms text, delivery text,
  show_bank boolean not null default true,
  show_terms boolean not null default true,
  show_delivery boolean not null default true,
  show_signature boolean not null default true,
  show_seal boolean not null default true,
  pdf_template text,
  quote_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists invoices_company_idx on public.invoices(company_id);
create index if not exists invoices_client_idx on public.invoices(client_id);
create unique index if not exists invoices_number_unique on public.invoices(company_id, invoice_number);
grant select, insert, update, delete on public.invoices to authenticated;
grant all on public.invoices to service_role;
alter table public.invoices enable row level security;
drop policy if exists "invoices_owner" on public.invoices;
create policy "invoices_owner" on public.invoices for all to authenticated
  using (public.is_company_owner(company_id)) with check (public.is_company_owner(company_id));

create table if not exists public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  item_name text not null,
  description text,
  quantity numeric(14,2) not null default 1,
  unit text,
  unit_price numeric(14,2) not null default 0,
  discount numeric(14,2) not null default 0,
  amount numeric(14,2) not null default 0,
  notes text,
  show_notes boolean not null default false,
  sort_order int not null default 0
);
create index if not exists invoice_items_invoice_idx on public.invoice_items(invoice_id);
grant select, insert, update, delete on public.invoice_items to authenticated;
grant all on public.invoice_items to service_role;
alter table public.invoice_items enable row level security;
drop policy if exists "invoice_items_owner" on public.invoice_items;
create policy "invoice_items_owner" on public.invoice_items for all to authenticated
  using (exists (select 1 from public.invoices i where i.id = invoice_id and public.is_company_owner(i.company_id)))
  with check (exists (select 1 from public.invoices i where i.id = invoice_id and public.is_company_owner(i.company_id)));

-- ============ PAYMENTS ============
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  payment_date date not null default current_date,
  amount numeric(14,2) not null check (amount > 0),
  payment_method text not null check (payment_method in ('Cash','Bank','Cheque','PayNow','Transfer')),
  reference_number text, remarks text,
  created_at timestamptz not null default now()
);
create index if not exists payments_invoice_idx on public.payments(invoice_id);
grant select, insert, update, delete on public.payments to authenticated;
grant all on public.payments to service_role;
alter table public.payments enable row level security;
drop policy if exists "payments_owner" on public.payments;
create policy "payments_owner" on public.payments for all to authenticated
  using (exists (select 1 from public.invoices i where i.id = invoice_id and public.is_company_owner(i.company_id)))
  with check (exists (select 1 from public.invoices i where i.id = invoice_id and public.is_company_owner(i.company_id)));

create or replace function public.recalc_invoice_totals()
returns trigger language plpgsql security definer set search_path = public as $$
declare inv_id uuid; inv record; total_paid numeric(14,2); new_status text;
begin
  inv_id := coalesce(new.invoice_id, old.invoice_id);
  select * into inv from public.invoices where id = inv_id;
  if not found then return null; end if;
  select coalesce(sum(amount), 0) into total_paid from public.payments where invoice_id = inv_id;
  if total_paid >= inv.total and inv.total > 0 then new_status := 'Paid';
  elsif total_paid > 0 then new_status := 'Partial';
  else new_status := case when inv.status in ('Paid','Partial') then 'Sent' else inv.status end;
  end if;
  update public.invoices set paid_amount = total_paid,
    balance_due = inv.total - total_paid, status = new_status, updated_at = now()
    where id = inv_id;
  return null;
end $$;

drop trigger if exists payments_recalc_ins on public.payments;
drop trigger if exists payments_recalc_upd on public.payments;
drop trigger if exists payments_recalc_del on public.payments;
create trigger payments_recalc_ins after insert on public.payments for each row execute function public.recalc_invoice_totals();
create trigger payments_recalc_upd after update on public.payments for each row execute function public.recalc_invoice_totals();
create trigger payments_recalc_del after delete on public.payments for each row execute function public.recalc_invoice_totals();

-- ============ QUOTES ============
create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete restrict,
  quote_number text not null,
  quote_date date not null default current_date,
  expiry_date date,
  status text not null default 'Draft' check (status in ('Draft','Sent','Accepted','Rejected','Expired')),
  currency text not null default 'SGD',
  subject text,
  contact_person text,
  project_location text,
  subtotal numeric(14,2) not null default 0,
  discount numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  notes text, terms text, delivery text,
  show_bank boolean not null default true,
  show_terms boolean not null default true,
  show_delivery boolean not null default true,
  show_signature boolean not null default true,
  show_seal boolean not null default true,
  pdf_template text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists quotes_company_idx on public.quotes(company_id);
create unique index if not exists quotes_number_unique on public.quotes(company_id, quote_number);
grant select, insert, update, delete on public.quotes to authenticated;
grant all on public.quotes to service_role;
alter table public.quotes enable row level security;
drop policy if exists "quotes_owner" on public.quotes;
create policy "quotes_owner" on public.quotes for all to authenticated
  using (public.is_company_owner(company_id)) with check (public.is_company_owner(company_id));

create table if not exists public.quote_items (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes(id) on delete cascade,
  item_name text not null,
  description text,
  quantity numeric(14,2) not null default 1,
  unit text,
  unit_price numeric(14,2) not null default 0,
  discount numeric(14,2) not null default 0,
  amount numeric(14,2) not null default 0,
  notes text,
  show_notes boolean not null default false,
  sort_order int not null default 0
);
create index if not exists quote_items_quote_idx on public.quote_items(quote_id);
grant select, insert, update, delete on public.quote_items to authenticated;
grant all on public.quote_items to service_role;
alter table public.quote_items enable row level security;
drop policy if exists "quote_items_owner" on public.quote_items;
create policy "quote_items_owner" on public.quote_items for all to authenticated
  using (exists (select 1 from public.quotes q where q.id = quote_id and public.is_company_owner(q.company_id)))
  with check (exists (select 1 from public.quotes q where q.id = quote_id and public.is_company_owner(q.company_id)));

-- ============ STORAGE ============
insert into storage.buckets (id, name, public) values ('company-assets','company-assets', false)
  on conflict (id) do nothing;

drop policy if exists "company_assets_select" on storage.objects;
create policy "company_assets_select" on storage.objects for select to authenticated
  using (bucket_id = 'company-assets' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "company_assets_insert" on storage.objects;
create policy "company_assets_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'company-assets' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "company_assets_update" on storage.objects;
create policy "company_assets_update" on storage.objects for update to authenticated
  using (bucket_id = 'company-assets' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "company_assets_delete" on storage.objects;
create policy "company_assets_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'company-assets' and (storage.foldername(name))[1] = auth.uid()::text);
