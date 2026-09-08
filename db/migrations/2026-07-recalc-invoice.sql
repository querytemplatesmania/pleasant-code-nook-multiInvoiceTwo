-- Run in the Supabase SQL editor for project iwdpmehnkhmarinhdqtd.
-- #3: Recomputes paid_amount, balance_due, and status for an invoice from
-- the payments table. Called by the client after saving an invoice edit so
-- totals stay in sync when the invoice total changes.

create or replace function public.recalc_invoice(_invoice_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_total numeric(14,2);
  v_paid numeric(14,2);
  v_company uuid;
  v_status text;
  v_current text;
begin
  select company_id, total, status into v_company, v_total, v_current
    from public.invoices where id = _invoice_id;
  if v_company is null then raise exception 'invoice not found'; end if;
  if not public.is_company_owner(v_company) and not public.has_role(auth.uid(), 'admin') then
    raise exception 'forbidden';
  end if;
  select coalesce(sum(amount), 0) into v_paid from public.payments where invoice_id = _invoice_id;
  if v_paid >= v_total and v_total > 0 then v_status := 'Paid';
  elsif v_paid > 0 then v_status := 'Partial';
  else v_status := case when v_current in ('Paid','Partial') then 'Sent' else v_current end;
  end if;
  update public.invoices
    set paid_amount = v_paid,
        balance_due = greatest(v_total - v_paid, 0),
        status = v_status,
        updated_at = now()
    where id = _invoice_id;
end $$;

grant execute on function public.recalc_invoice(uuid) to authenticated;
