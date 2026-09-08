-- Run in the Supabase SQL editor for project iwdpmehnkhmarinhdqtd.
-- #10: Move invoice/quote numbering into BEFORE INSERT triggers so a failed
-- INSERT never advances the sequence. Clients may leave invoice_number /
-- quote_number NULL on insert; the trigger fills it in. Existing edit paths
-- (which pass the pre-existing number back) are unaffected.

-- ---- Allow NULL on insert so the trigger can assign it ----
alter table public.invoices  alter column invoice_number drop not null;
alter table public.quotes    alter column quote_number   drop not null;

-- ---- Invoice trigger ----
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

-- ---- Quote trigger ----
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
