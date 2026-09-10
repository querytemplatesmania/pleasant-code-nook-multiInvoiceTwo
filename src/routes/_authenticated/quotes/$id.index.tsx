import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import type { Company, Client, Quote, QuoteItem } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Download, Pencil, Plus, Printer } from "lucide-react";
import { formatDate, formatMoney } from "@/lib/format";
// @react-pdf/renderer and QuotePdf are imported lazily inside handlers to keep them out of the SSR bundle.
import { resolveNotes, resolveTerms, resolveDelivery } from "@/lib/defaults";
import { parseDocImages } from "@/lib/doc-images";
import { AdditionalNoteCard } from "@/features/additional-note/AdditionalNoteCard";

export const Route = createFileRoute("/_authenticated/quotes/$id/")({
  component: QuoteDetail,
});

function QuoteDetail() {
  const { id } = useParams({ from: "/_authenticated/quotes/$id/" });
  const { data, isLoading, error } = useQuery({
    queryKey: ["quote-detail", id],
    queryFn: async () => {
      const [{ data: q, error: qErr }, { data: items }] = await Promise.all([
        supabase.from("quotes").select("*").eq("id", id).maybeSingle(),
        supabase.from("quote_items").select("*").eq("quote_id", id).order("sort_order"),
      ]);
      if (qErr) throw qErr;
      if (!q) return null;
      const quote = q as Quote;
      const [{ data: company }, { data: client }] = await Promise.all([
        supabase.from("companies").select("*").eq("id", quote.company_id).maybeSingle(),
        quote.client_id
          ? supabase.from("clients").select("*").eq("id", quote.client_id).maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      return { q: quote, items: (items ?? []) as QuoteItem[], company: (company ?? null) as Company | null, client: (client ?? null) as Client | null };
    },
  });
  if (isLoading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  if (error) return <div className="p-6 text-sm text-destructive">Failed to load quote: {(error as Error).message}</div>;
  if (!data) return <div className="p-6 text-sm text-muted-foreground">Quote not found. <Link to="/quotes" className="underline">Back to quotes</Link></div>;
  const { q, items, company, client } = data;
  if (!company) return <div className="p-6 text-sm text-destructive">Company for this quote was not found.</div>;
  if (!client) return <div className="p-6 text-sm text-destructive">Client for this quote was not found.</div>;
  const sym = company.currency_symbol; const pos = company.symbol_position;
  const buildPdf = async () => {
    const [{ pdf }, { QuotePdf }] = await Promise.all([
      import("@react-pdf/renderer"),
      import("@/features/pdf/InvoicePdf"),
    ]);
    return pdf(<QuotePdf quote={q} items={items} company={company} client={client} />).toBlob();
  };
  const print = async () => {
    const blob = await buildPdf();
    const w = window.open(URL.createObjectURL(blob));
    w?.addEventListener("load", () => w.print());
  };
  const download = async () => {
    const blob = await buildPdf();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${q.quote_number}.pdf`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button asChild variant="ghost" size="icon"><Link to="/quotes"><ArrowLeft className="h-4 w-4" /></Link></Button>
          <div className="min-w-0"><h1 className="text-2xl font-bold font-mono truncate">{q.quote_number}</h1><p className="text-sm text-muted-foreground">{formatDate(q.quote_date)}{q.expiry_date && ` · valid till ${formatDate(q.expiry_date)}`}</p></div>
          <Badge>{q.status}</Badge>
          <StampToggle id={q.id} value={q.show_status_stamp ?? true} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><Link to="/quotes/new"><Plus className="h-4 w-4 mr-1" /> New quote</Link></Button>
          <Button variant="outline" onClick={print}><Printer className="h-4 w-4 mr-1" /> Print</Button>
          <Button variant="outline" onClick={download}><Download className="h-4 w-4 mr-1" /> Download PDF</Button>
          <Button asChild><Link to="/quotes/$id/edit" params={{ id }}><Pencil className="h-4 w-4 mr-1" /> Edit</Link></Button>
        </div>
      </div>
      {(q.subject || q.contact_person) && (
        <Card><CardContent className="pt-6 grid gap-2 md:grid-cols-2 text-sm">
          {q.subject && <div><span className="font-semibold">Subject: </span>{q.subject}</div>}
          {q.contact_person && <div>{q.contact_person}</div>}
        </CardContent></Card>
      )}
      <Card>
        <CardHeader><CardTitle>Items</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm min-w-[560px]">
            <thead className="text-left text-muted-foreground border-b"><tr><th className="py-2">Item</th><th>Qty</th><th className="text-right">Rate</th><th className="text-right">Discount</th><th className="text-right">Amount</th></tr></thead>
            <tbody>{items.map((it) => (
              <>
                <tr key={it.id} className="border-b"><td className="py-2 font-medium">{it.item_name}</td><td>{Number(it.quantity)}</td><td className="text-right">{formatMoney(Number(it.unit_price), sym, pos)}</td><td className="text-right">{Number(it.discount) > 0 ? formatMoney(Number(it.discount), sym, pos) : "—"}</td><td className="text-right">{formatMoney(Number(it.amount), sym, pos)}</td></tr>
                {it.show_notes && it.notes && <tr className="border-b bg-muted/30"><td colSpan={5} className="text-xs italic px-2 py-1 text-muted-foreground">{it.notes}</td></tr>}
              </>
            ))}</tbody>
          </table>
          <div className="mt-4 max-w-xs ml-auto space-y-1 text-sm">
            <div className="flex justify-between"><span>Subtotal</span><span>{formatMoney(q.subtotal, sym, pos)}</span></div>
            <div className="flex justify-between"><span>Discount</span><span>{formatMoney(q.discount, sym, pos)}</span></div>
            
            <div className="flex justify-between font-semibold border-t pt-1"><span>Total</span><span>{formatMoney(q.total, sym, pos)}</span></div>
          </div>
        </CardContent>
      </Card>
      {parseDocImages(q.images).length > 0 && (
        <Card>
          <CardHeader><CardTitle>Images</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {parseDocImages(q.images).map((img, i) => (
              <a key={`${img.url}-${i}`} href={img.url} target="_blank" rel="noreferrer" className="rounded-md border overflow-hidden block">
                {img.caption && <h2 className="px-2 pt-2 text-sm font-semibold truncate">{img.caption}</h2>}
                <img src={img.url} alt={img.caption || `Attachment ${i + 1}`} className="w-full h-24 object-cover" />
              </a>
            ))}
          </CardContent>
        </Card>
      )}
      <AdditionalNoteCard note={q.additional_note} />
      <Card>
        <CardContent className="pt-6 grid gap-4 md:grid-cols-3 text-sm">
          {q.show_bank !== false && <div><div className="font-semibold mb-1">Bank details / Notes</div><p className="text-muted-foreground whitespace-pre-line">{resolveNotes(q.notes, company?.bank_details)}</p></div>}
          {q.show_terms !== false && <div><div className="font-semibold mb-1">Terms & conditions</div><p className="text-muted-foreground whitespace-pre-line">{resolveTerms(q.terms, company?.terms_conditions)}</p></div>}
          {q.show_delivery !== false && <div><div className="font-semibold mb-1">Delivery</div><p className="text-muted-foreground whitespace-pre-line">{resolveDelivery(q.delivery, company?.delivery_details)}</p></div>}
        </CardContent>
      </Card>
    </div>
  );
}

function StampToggle({ id, value }: { id: string; value: boolean }) {
  const qc = useQueryClient();
  const [on, setOn] = useState(value);
  return (
    <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
      <Switch
        checked={on}
        onCheckedChange={async (v) => {
          setOn(v);
          const { error } = await supabase.from("quotes").update({ show_status_stamp: v }).eq("id", id);
          if (error) { setOn(!v); toast.error(error.message); return; }
          toast.success(v ? "Status stamp shown on PDF" : "Status stamp hidden on PDF");
          qc.invalidateQueries({ queryKey: ["quote-detail", id] });
          qc.invalidateQueries({ queryKey: ["quotes"] });
        }}
      />
      <span>Stamp on PDF</span>
    </label>
  );
}

