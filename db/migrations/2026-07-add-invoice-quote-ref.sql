-- Run in the Supabase SQL editor for project iwdpmehnkhmarinhdqtd.
-- Adds a quote_ref column on invoices so a converted invoice keeps a
-- pointer to the source quote number (e.g. "QT-2026-0001").
alter table public.invoices
  add column if not exists quote_ref text;
