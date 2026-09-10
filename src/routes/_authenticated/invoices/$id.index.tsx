import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Invoice, InvoiceItem, Company, Client, Payment } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ArrowLeft, Download, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { formatDate, formatMoney } from "@/lib/format";
import { useState } from "react";
import { AdditionalNoteCard } from "@/features/additional-note/AdditionalNoteCard";
import { toast } from "sonner";
// @react-pdf/renderer and InvoicePdf are imported lazily inside handlers to keep them out of the SSR bundle.
import { resolveNotes, resolveTerms, resolveDelivery } from "@/lib/defaults";
import { parseDocImages } from "@/lib/doc-images";

export const Route = createFileRoute("/_authenticated/invoices/$id/")({
  component: InvoiceDetail,
});

function InvoiceDetail() {
  const { id } = useParams({ from: "/_authenticated/invoices/$id" });
  const qc = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ["invoice-detail", id],
    queryFn: async () => {
      const [{ data: inv, error: iErr }, { data: items }, { data: pays }] = await Promise.all([
        supabase.from("invoices").select("*").eq("id", id).maybeSingle(),
        supabase.from("invoice_items").select("*").eq("invoice_id", id).order("sort_order"),
        supabase.from("payments").select("*").eq("invoice_id", id).order("payment_date", { ascending: false }),
      ]);
      if (iErr) throw iErr;
      if (!inv) return null;
      const invoice = inv as Invoice;
      const [{ data: company }, { data: client }] = await Promise.all([
        supabase.from("companies").select("*").eq("id", invoice.company_id).maybeSingle(),
        invoice.client_id
          ? supabase.from("clients").select("*").eq("id", invoice.client_id).maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      return {
        inv: invoice,
        items: (items ?? []) as InvoiceItem[],
        payments: (pays ?? []) as Payment[],
        company: (company ?? null) as Company | null,
        client: (client ?? null) as Client | null,
      };
    },
  });

  if (isLoading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  if (error) return <div className="p-6 text-sm text-destructive">Failed to load invoice: {(error as Error).message}</div>;
  if (!data) return <div className="p-6 text-sm text-muted-foreground">Invoice not found. <Link to="/invoices" className="underline">Back to invoices</Link></div>;
  const { inv, items, payments, company, client } = data;
  if (!company) return <div className="p-6 text-sm text-destructive">Company for this invoice was not found.</div>;
  if (!client) return <div className="p-6 text-sm text-destructive">Client for this invoice was not found.</div>;
  const sym = company?.currency_symbol; const pos = company?.symbol_position;

  const doPrint = async () => {
    const [{ pdf }, { InvoicePdf }] = await Promise.all([
      import("@react-pdf/renderer"),
      import("@/features/pdf/InvoicePdf"),
    ]);
    const blob = await pdf(<InvoicePdf inv={inv} items={items} company={company} client={client} payments={payments} />).toBlob();
    const url = URL.createObjectURL(blob);
    const w = window.open(url);
    w?.addEventListener("load", () => w.print());
  };

  const doDownload = async () => {
    const [{ pdf }, { InvoicePdf }] = await Promise.all([
      import("@react-pdf/renderer"),
      import("@/features/pdf/InvoicePdf"),
    ]);
    const blob = await pdf(<InvoicePdf inv={inv} items={items} company={company} client={client} payments={payments} />).toBlob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${inv.invoice_number}.pdf`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button asChild variant="ghost" size="icon"><Link to="/invoices"><ArrowLeft className="h-4 w-4" /></Link></Button>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold font-mono truncate">{inv.invoice_number}</h1>
            <p className="text-sm text-muted-foreground">{formatDate(inv.invoice_date)}{inv.due_date && ` · due ${formatDate(inv.due_date)}`}</p>
          </div>
          <Badge>{inv.status}</Badge>
          <StampToggle kind="invoices" id={inv.id} value={inv.show_status_stamp ?? true} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><Link to="/invoices/new"><Plus className="h-4 w-4 mr-1" /> New invoice</Link></Button>
          <Button variant="outline" onClick={doPrint}><Printer className="h-4 w-4 mr-1" /> Print</Button>
          <Button variant="outline" onClick={doDownload}><Download className="h-4 w-4 mr-1" /> Download PDF</Button>
          <Button asChild><Link to="/invoices/$id/edit" params={{ id }}><Pencil className="h-4 w-4 mr-1" /> Edit</Link></Button>
        </div>
      </div>

      {(inv.subject || inv.contact_person) && (
        <Card>
          <CardContent className="pt-6 grid gap-2 md:grid-cols-2 text-sm">
            {inv.subject && <div><span className="font-semibold">Subject: </span>{inv.subject}</div>}
            {inv.contact_person && <div>{inv.contact_person}</div>}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader><CardTitle>Items</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm min-w-[560px]">
              <thead className="text-left text-muted-foreground border-b">
                <tr><th className="py-2">Item</th><th>Qty</th><th className="text-right">Rate</th><th className="text-right">Discount</th><th className="text-right">Amount</th></tr>
              </thead>
              <tbody>
                {items.map((it) => (
                  <>
                    <tr key={it.id} className="border-b">
                      <td className="py-2"><div className="font-medium">{it.item_name}</div>{it.description && <div className="text-xs text-muted-foreground">{it.description}</div>}</td>
                      <td>{Number(it.quantity)}</td>
                      <td className="text-right">{formatMoney(Number(it.unit_price), sym, pos)}</td>
                      <td className="text-right">{Number(it.discount) > 0 ? formatMoney(Number(it.discount), sym, pos) : "—"}</td>
                      <td className="text-right font-medium">{formatMoney(Number(it.amount), sym, pos)}</td>
                    </tr>
                    {it.show_notes && it.notes && (
                      <tr className="border-b bg-muted/30"><td colSpan={5} className="text-xs text-muted-foreground italic py-1 px-2 whitespace-pre-line">{it.notes}</td></tr>
                    )}
                  </>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card className="lg:col-span-1">
          <CardHeader><CardTitle>Notes, terms & delivery</CardTitle></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-3 text-sm">
            {inv.show_bank !== false && <Block title="Bank details / Notes" text={resolveNotes(inv.notes, company?.bank_details)} />}
            {inv.show_terms !== false && <Block title="Terms & conditions" text={resolveTerms(inv.terms, company?.terms_conditions)} />}
            {inv.show_delivery !== false && <Block title="Delivery" text={resolveDelivery(inv.delivery, company?.delivery_details)} />}
          </CardContent>
        </Card>

        {parseDocImages(inv.images).length > 0 && (
        <Card>
          <CardHeader><CardTitle>Images</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {parseDocImages(inv.images).map((img, i) => (
              <a key={`${img.url}-${i}`} href={img.url} target="_blank" rel="noreferrer" className="rounded-md border overflow-hidden block">
                {img.caption && <h2 className="px-2 pt-2 text-sm font-semibold truncate">{img.caption}</h2>}
                <img src={img.url} alt={img.caption || `Attachment ${i + 1}`} className="w-full h-24 object-cover" />
              </a>
            ))}
          </CardContent>
        </Card>
      )}
      <AdditionalNoteCard note={inv.additional_note} className="lg:col-span-1" />


        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Summary</CardTitle></CardHeader>
            <CardContent className="text-sm space-y-2">
              <Row l="Client" v={client?.client_name ?? "-"} />
              <Row l="Company" v={company?.company_name ?? "-"} />
              <div className="border-t pt-2" />
              <Row l="Subtotal" v={formatMoney(inv.subtotal, sym, pos)} />
              <Row l="Discount" v={formatMoney(inv.discount, sym, pos)} />
              
              <div className="flex justify-between font-semibold text-base border-t pt-2"><span>Total</span><span>{formatMoney(inv.total, sym, pos)}</span></div>
              <Row l="Paid" v={formatMoney(inv.paid_amount, sym, pos)} />
              <div className="flex justify-between font-semibold text-rose-600"><span>Balance</span><span>{formatMoney(inv.balance_due, sym, pos)}</span></div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Payments</CardTitle>
              <AddPayment invoiceId={inv.id} balance={Number(inv.balance_due)} />
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {payments.length === 0 && <div className="text-muted-foreground">No payments yet.</div>}
              {payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between border-b pb-1">
                  <div>
                    <div className="font-medium">{formatMoney(Number(p.amount), sym, pos)} <span className="text-xs text-muted-foreground">· {p.payment_method}</span></div>
                    <div className="text-xs text-muted-foreground">{formatDate(p.payment_date)}{p.reference_number ? ` · ${p.reference_number}` : ""}</div>
                  </div>
                  <Button variant="ghost" size="icon" onClick={async () => {
                    const { error } = await supabase.from("payments").delete().eq("id", p.id);
                    if (error) toast.error(error.message); else { toast.success("Removed"); qc.invalidateQueries({ queryKey: ["invoice-detail", id] }); qc.invalidateQueries({ queryKey: ["invoices"] }); }
                  }}><Trash2 className="h-4 w-4 text-rose-600" /></Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}


function StampToggle({ kind, id, value }: { kind: "invoices" | "quotes"; id: string; value: boolean }) {
  const qc = useQueryClient();
  const [on, setOn] = useState(value);
  const detailKey = kind === "invoices" ? "invoice-detail" : "quote-detail";
  const listKey = kind === "invoices" ? "invoices" : "quotes";
  return (
    <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
      <Switch
        checked={on}
        onCheckedChange={async (v) => {
          setOn(v);
          const { error } = await supabase.from(kind).update({ show_status_stamp: v }).eq("id", id);
          if (error) { setOn(!v); toast.error(error.message); return; }
          toast.success(v ? "Status stamp shown on PDF" : "Status stamp hidden on PDF");
          qc.invalidateQueries({ queryKey: [detailKey, id] });
          qc.invalidateQueries({ queryKey: [listKey] });
        }}
      />
      <span>Stamp on PDF</span>
    </label>
  );
}

function Row({ l, v }: { l: string; v: string }) {
  return <div className="flex justify-between"><span className="text-muted-foreground">{l}</span><span>{v}</span></div>;
}


function Block({ title, text }: { title: string; text?: string | null }) {
  if (!text) return null;
  return (
    <div>
      <div className="font-medium mb-1">{title}</div>
      <p className="text-muted-foreground whitespace-pre-line">{text}</p>
    </div>
  );
}

function AddPayment({ invoiceId, balance }: { invoiceId: string; balance: number }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState<number>(balance);
  const [method, setMethod] = useState("Bank");
  const [ref, setRef] = useState("");
  const [remarks, setRemarks] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  const add = useMutation({
    mutationFn: async () => {
      if (amount <= 0) throw new Error("Amount must be > 0");
      if (amount > balance + 0.01) throw new Error("Amount exceeds balance");
      const { error } = await supabase.from("payments").insert({
        invoice_id: invoiceId, amount, payment_method: method, reference_number: ref || null, remarks: remarks || null, payment_date: date,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Payment added");
      qc.invalidateQueries({ queryKey: ["invoice-detail", invoiceId] });
      qc.invalidateQueries({ queryKey: ["invoices"] });
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm"><Plus className="h-4 w-4 mr-1" /> Add</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Add payment</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1"><Label>Date</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div className="space-y-1"><Label>Amount</Label><Input type="number" step="0.01" value={amount} onChange={(e) => setAmount(Number(e.target.value))} /></div>
          <div className="space-y-1">
            <Label>Method</Label>
            <Select value={method} onValueChange={setMethod}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{["Cash", "Bank", "Cheque", "PayNow", "Transfer"].map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1"><Label>Reference</Label><Input value={ref} onChange={(e) => setRef(e.target.value)} /></div>
          <div className="space-y-1"><Label>Remarks</Label><Textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={() => add.mutate()} disabled={add.isPending}>{add.isPending ? "Saving…" : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
