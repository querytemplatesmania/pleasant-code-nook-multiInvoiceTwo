-- Remove shipping field from invoices and quotes
alter table public.invoices drop column if exists shipping;
alter table public.quotes drop column if exists shipping;
