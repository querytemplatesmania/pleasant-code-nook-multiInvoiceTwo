-- Run in the Supabase SQL editor for project iwdpmehnkhmarinhdqtd.
-- Hardening fixes:
--   #2 atomic item replacement RPCs
--   #4 atomic quote → invoice conversion RPC
--   #6 grant INSERT/UPDATE/DELETE on app_settings to authenticated (RLS still gates admin)

-- ============ #6: app_settings write grants ============
-- Ensure the table exists before granting (safe if db/app_settings.sql was skipped).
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

-- ============ #2a: atomic invoice items replace ============
-- Deletes existing items and inserts new ones in a single transaction.
-- Payload shape: jsonb array of { item_name, description, quantity, unit, unit_price,
--   discount, amount, notes, show_notes, sort_order }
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
grant execute on function public.replace_invoice_items(uuid, jsonb) to authenticated;

-- ============ #2b: atomic quote items replace ============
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
grant execute on function public.replace_quote_items(uuid, jsonb) to authenticated;

-- ============ #4: atomic quote → invoice conversion ============
-- Copies the quote (+ its items) into a new invoice, marks the source quote as Accepted,
-- and returns the new invoice id. All-or-nothing inside a single transaction.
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
grant execute on function public.convert_quote_to_invoice(uuid) to authenticated;
