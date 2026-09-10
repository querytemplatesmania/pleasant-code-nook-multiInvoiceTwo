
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
revoke execute on function public.has_role(uuid, app_role) from public, anon;
grant execute on function public.has_role(uuid, app_role) to authenticated;

drop policy if exists "user_roles_select_admin" on public.user_roles;
create policy "user_roles_select_admin" on public.user_roles for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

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

insert into public.user_roles (user_id, role)
select id, 'admin'::app_role from auth.users
  where lower(email) = 'info@uniqueidsg.com' and email_confirmed_at is not null
on conflict (user_id, role) do nothing;

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
grant select on public.app_settings to anon, authenticated;
grant insert, update, delete on public.app_settings to authenticated;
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

insert into public.app_settings (key, value) values ('signup_enabled', 'false'::jsonb)
  on conflict (key) do nothing;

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

drop policy if exists "company_assets_admin_all" on storage.objects;
create policy "company_assets_admin_all" on storage.objects for all to authenticated
  using (bucket_id = 'company-assets' and public.has_role(auth.uid(), 'admin'))
  with check (bucket_id = 'company-assets' and public.has_role(auth.uid(), 'admin'));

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

revoke execute on function public.next_invoice_number(uuid) from public, anon;
revoke execute on function public.next_quote_number(uuid) from public, anon;
revoke execute on function public.is_company_owner(uuid) from public, anon;
grant execute on function public.next_invoice_number(uuid) to authenticated;
grant execute on function public.next_quote_number(uuid) to authenticated;
grant execute on function public.is_company_owner(uuid) to authenticated;

create or replace function public.assign_invoice_number()
returns trigger language plpgsql security definer set search_path = public as $$
declare n bigint; p text;
begin
  if new.invoice_number is not null and new.invoice_number <> '' then
    return new;
  end if;
  select current_number + 1 into n from public.invoice_sequences
    where company_id = new.company_id for update;
  if n is null then
    insert into public.invoice_sequences(company_id, current_number) values (new.company_id, 1);
    n := 1;
  else
    update public.invoice_sequences set current_number = n where company_id = new.company_id;
  end if;
  select invoice_prefix into p from public.companies where id = new.company_id;
  new.invoice_number := coalesce(p, 'INV-') || lpad(n::text, 6, '0');
  return new;
end $$;

drop trigger if exists invoices_assign_number on public.invoices;
create trigger invoices_assign_number
  before insert on public.invoices
  for each row execute function public.assign_invoice_number();

create or replace function public.assign_quote_number()
returns trigger language plpgsql security definer set search_path = public as $$
declare n bigint; p text;
begin
  if new.quote_number is not null and new.quote_number <> '' then
    return new;
  end if;
  select current_number + 1 into n from public.quote_sequences
    where company_id = new.company_id for update;
  if n is null then
    insert into public.quote_sequences(company_id, current_number) values (new.company_id, 1);
    n := 1;
  else
    update public.quote_sequences set current_number = n where company_id = new.company_id;
  end if;
  select quote_prefix into p from public.companies where id = new.company_id;
  new.quote_number := coalesce(p, 'QT-') || lpad(n::text, 6, '0');
  return new;
end $$;

drop trigger if exists quotes_assign_number on public.quotes;
create trigger quotes_assign_number
  before insert on public.quotes
  for each row execute function public.assign_quote_number();

create or replace function public.replace_invoice_items(_invoice_id uuid, _items jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_company uuid;
begin
  select company_id into v_company from public.invoices where id = _invoice_id;
  if v_company is null then raise exception 'invoice not found'; end if;
  if not public.is_company_owner(v_company) and not public.has_role(auth.uid(), 'admin') then
    raise exception 'forbidden';
  end if;
  delete from public.invoice_items where invoice_id = _invoice_id;
  if jsonb_array_length(coalesce(_items, '[]'::jsonb)) > 0 then
    insert into public.invoice_items
      (invoice_id, item_name, description, quantity, unit, unit_price, discount, amount, notes, show_notes, sort_order)
    select
      _invoice_id,
      coalesce(x->>'item_name',''),
      x->>'description',
      coalesce((x->>'quantity')::numeric, 1),
      x->>'unit',
      coalesce((x->>'unit_price')::numeric, 0),
      coalesce((x->>'discount')::numeric, 0),
      coalesce((x->>'amount')::numeric, 0),
      x->>'notes',
      coalesce((x->>'show_notes')::boolean, false),
      coalesce((x->>'sort_order')::int, 0)
    from jsonb_array_elements(_items) as x;
  end if;
end $$;
revoke execute on function public.replace_invoice_items(uuid, jsonb) from public, anon;
grant execute on function public.replace_invoice_items(uuid, jsonb) to authenticated;

create or replace function public.replace_quote_items(_quote_id uuid, _items jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_company uuid;
begin
  select company_id into v_company from public.quotes where id = _quote_id;
  if v_company is null then raise exception 'quote not found'; end if;
  if not public.is_company_owner(v_company) and not public.has_role(auth.uid(), 'admin') then
    raise exception 'forbidden';
  end if;
  delete from public.quote_items where quote_id = _quote_id;
  if jsonb_array_length(coalesce(_items, '[]'::jsonb)) > 0 then
    insert into public.quote_items
      (quote_id, item_name, description, quantity, unit, unit_price, discount, amount, notes, show_notes, sort_order)
    select
      _quote_id,
      coalesce(x->>'item_name',''),
      x->>'description',
      coalesce((x->>'quantity')::numeric, 1),
      x->>'unit',
      coalesce((x->>'unit_price')::numeric, 0),
      coalesce((x->>'discount')::numeric, 0),
      coalesce((x->>'amount')::numeric, 0),
      x->>'notes',
      coalesce((x->>'show_notes')::boolean, false),
      coalesce((x->>'sort_order')::int, 0)
    from jsonb_array_elements(_items) as x;
  end if;
end $$;
revoke execute on function public.replace_quote_items(uuid, jsonb) from public, anon;
grant execute on function public.replace_quote_items(uuid, jsonb) to authenticated;

create or replace function public.convert_quote_to_invoice(_quote_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  q record;
  v_num text;
  v_inv_id uuid;
begin
  select * into q from public.quotes where id = _quote_id;
  if not found then raise exception 'quote not found'; end if;
  if not public.is_company_owner(q.company_id) and not public.has_role(auth.uid(), 'admin') then
    raise exception 'forbidden';
  end if;

  v_num := public.next_invoice_number(q.company_id);

  insert into public.invoices (
    company_id, client_id, invoice_number, invoice_date, status, currency,
    subject, contact_person, project_location,
    subtotal, discount, total, paid_amount, balance_due,
    notes, terms, delivery,
    show_bank, show_terms, show_delivery, show_signature, show_seal,
    pdf_template, quote_ref
  ) values (
    q.company_id, q.client_id, v_num, current_date, 'Draft', q.currency,
    q.subject, q.contact_person, q.project_location,
    q.subtotal, q.discount, q.total, 0, q.total,
    q.notes, q.terms, q.delivery,
    q.show_bank, q.show_terms, q.show_delivery, q.show_signature, q.show_seal,
    q.pdf_template, q.quote_number
  )
  returning id into v_inv_id;

  insert into public.invoice_items
    (invoice_id, item_name, description, quantity, unit, unit_price, discount, amount, notes, show_notes, sort_order)
  select
    v_inv_id, item_name, description, quantity, unit, unit_price, discount, amount, notes, show_notes, sort_order
  from public.quote_items where quote_id = _quote_id;

  update public.quotes set status = 'Accepted', updated_at = now() where id = _quote_id;

  return v_inv_id;
end $$;
revoke execute on function public.convert_quote_to_invoice(uuid) from public, anon;
grant execute on function public.convert_quote_to_invoice(uuid) to authenticated;

create or replace function public.recalc_invoice(_invoice_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_total numeric(14,2);
  v_paid numeric(14,2);
  v_company uuid;
  v_status text;
  v_current text;
begin
  select company_id, total, status into v_company, v_total, v_current
    from public.invoices where id = _invoice_id;
  if v_company is null then raise exception 'invoice not found'; end if;
  if not public.is_company_owner(v_company) and not public.has_role(auth.uid(), 'admin') then
    raise exception 'forbidden';
  end if;
  select coalesce(sum(amount), 0) into v_paid from public.payments where invoice_id = _invoice_id;
  if v_paid >= v_total and v_total > 0 then v_status := 'Paid';
  elsif v_paid > 0 then v_status := 'Partial';
  else v_status := case when v_current in ('Paid','Partial') then 'Sent' else v_current end;
  end if;
  update public.invoices
    set paid_amount = v_paid,
        balance_due = greatest(v_total - v_paid, 0),
        status = v_status,
        updated_at = now()
    where id = _invoice_id;
end $$;
revoke execute on function public.recalc_invoice(uuid) from public, anon;
grant execute on function public.recalc_invoice(uuid) to authenticated;
