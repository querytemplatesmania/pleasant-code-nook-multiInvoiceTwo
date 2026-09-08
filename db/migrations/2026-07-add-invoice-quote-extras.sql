-- Run in the Supabase SQL editor for project iwdpmehnkhmarinhdqtd.
-- Adds: subject + contact_person + 5 PDF visibility toggles + pdf_template
-- on invoices/quotes; pdf_template on companies. Does NOT drop GST columns
-- (they stay defaulted to 0 so historical data survives).

-- ============ invoices ============
alter table public.invoices
  add column if not exists subject text,
  add column if not exists contact_person text,
  add column if not exists show_bank boolean not null default true,
  add column if not exists show_terms boolean not null default true,
  add column if not exists show_delivery boolean not null default true,
  add column if not exists show_signature boolean not null default true,
  add column if not exists show_seal boolean not null default true,
  add column if not exists pdf_template text;

-- ============ quotes ============
alter table public.quotes
  add column if not exists subject text,
  add column if not exists contact_person text,
  add column if not exists show_bank boolean not null default true,
  add column if not exists show_terms boolean not null default true,
  add column if not exists show_delivery boolean not null default true,
  add column if not exists show_signature boolean not null default true,
  add column if not exists show_seal boolean not null default true,
  add column if not exists pdf_template text;

-- ============ companies ============
alter table public.companies
  add column if not exists pdf_template text not null default 'classic';
