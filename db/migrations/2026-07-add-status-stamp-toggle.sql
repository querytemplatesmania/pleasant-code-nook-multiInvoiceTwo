-- Adds a per-document toggle to show/hide the status stamp (SENT / PAID / etc.)
-- on the generated PDF. Defaults to true so existing docs keep their stamp.
alter table public.invoices
  add column if not exists show_status_stamp boolean not null default true;

alter table public.quotes
  add column if not exists show_status_stamp boolean not null default true;
