-- Run in the Supabase SQL editor for project iwdpmehnkhmarinhdqtd.
-- Extends the quotes.status check constraint to include 'Sent'.
alter table public.quotes drop constraint if exists quotes_status_check;
alter table public.quotes
  add constraint quotes_status_check
  check (status in ('Draft','Sent','Accepted','Rejected','Expired'));
