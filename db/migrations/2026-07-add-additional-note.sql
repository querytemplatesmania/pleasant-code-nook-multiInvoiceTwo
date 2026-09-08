-- Adds an "Additional Note" free-text field shown after the items table on
-- both invoices and quotes (screen + PDF). Safe to re-run.

alter table public.invoices
  add column if not exists additional_note text;

alter table public.quotes
  add column if not exists additional_note text;
