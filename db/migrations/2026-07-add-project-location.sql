-- Run in the Supabase SQL editor for project iwdpmehnkhmarinhdqtd.
-- Adds project_location on invoices and quotes.
alter table public.invoices add column if not exists project_location text;
alter table public.quotes   add column if not exists project_location text;
