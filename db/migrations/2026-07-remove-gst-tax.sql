-- Run in the Supabase SQL editor for project iwdpmehnkhmarinhdqtd.
-- Fully removes GST and per-item tax columns end-to-end.

alter table public.invoices
  drop column if exists gst_percent,
  drop column if exists gst_amount;

alter table public.quotes
  drop column if exists gst_percent,
  drop column if exists gst_amount;

alter table public.invoice_items
  drop column if exists tax;

alter table public.quote_items
  drop column if exists tax;

alter table public.companies
  drop column if exists gst_registered,
  drop column if exists gst_number;
