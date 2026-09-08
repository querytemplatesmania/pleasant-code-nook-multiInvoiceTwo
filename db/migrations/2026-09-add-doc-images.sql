-- Run in the Supabase SQL editor.
-- Optional image attachments (max 10, enforced in the app) for invoices & quotes.
-- Stored as an array of long-lived signed URLs in the existing company-assets bucket.

alter table public.invoices
  add column if not exists images text[] not null default '{}';

alter table public.quotes
  add column if not exists images text[] not null default '{}';
