import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";


import { supabase } from "@/integrations/supabase/client";
import type { Company, Client, Quote, QuoteItem, PdfTemplateId } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AutoTextarea } from "@/components/ui/auto-textarea";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SearchableCombobox } from "@/components/searchable-combobox";
import { DocImagesUploader } from "@/components/doc-images-uploader";
import { Trash2, Plus, StickyNote } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import { formatMoney } from "@/lib/format";
import { TEMPLATES } from "@/features/pdf/templates";

type ItemRow = Omit<QuoteItem, "id" | "quote_id" | "amount"> & { id?: string; amount: number };
const NUMERIC_CLS = "h-11 text-base";

const PROJECT_LOCATION_MAX = 500;
const projectLocationSchema = z
  .string()
  .trim()
  .max(PROJECT_LOCATION_MAX, `Project location must be ${PROJECT_LOCATION_MAX} characters or less`);

const ADDITIONAL_NOTE_MAX = 2000;
const additionalNoteSchema = z
  .string()
  .trim()
  .max(ADDITIONAL_NOTE_MAX, `Additional note must be ${ADDITIONAL_NOTE_MAX} characters or less`);

const blank = (n: number): ItemRow => ({ id: crypto.randomUUID(), item_name: "", description: null, quantity: 1, unit: "", unit_price: 0, discount: 0, amount: 0, notes: null, show_notes: false, sort_order: n });
const calcAmount = (it: ItemRow) => {
  const g = Number(it.quantity || 0) * Number(it.unit_price || 0);
  return Math.max(0, Number((g - Number(it.discount || 0)).toFixed(2)));
};

export function QuoteForm({ existingId }: { existingId?: string }) {
  const qc = useQueryClient();
  const nav = useNavigate();
  const isEdit = !!existingId;

  const { data: companies = [] } = useQuery({ queryKey: ["companies"], queryFn: async () => (await supabase.from("companies").select("*")).data as Company[] });
  const { data: clients = [] } = useQuery({ queryKey: ["clients"], queryFn: async () => (await supabase.from("clients").select("*").is("deleted_at", null)).data as Client[] });
  const { data: existing } = useQuery({
    queryKey: ["quote", existingId],
    enabled: isEdit,
    queryFn: async () => {
      const [{ data: q }, { data: its }] = await Promise.all([
        supabase.from("quotes").select("*").eq("id", existingId!).single(),
        supabase.from("quote_items").select("*").eq("quote_id", existingId!).order("sort_order"),
      ]);
      return { q: q as Quote, items: (its ?? []) as QuoteItem[] };
    },
  });

  const [companyId, setCompanyId] = useState("");
  const [clientId, setClientId] = useState("");
  const [subject, setSubject] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [projectLocation, setProjectLocation] = useState("");
  const [quoteDate, setQuoteDate] = useState(new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState("");
  const [status, setStatus] = useState<Quote["status"]>("Draft");
  const [notes, setNotes] = useState("");
  const [terms, setTerms] = useState("");
  const [delivery, setDelivery] = useState("");
  const [additionalNote, setAdditionalNote] = useState("");
  
  const [discount, setDiscount] = useState(0);
  const [items, setItems] = useState<ItemRow[]>([blank(0)]);
  const [showBank, setShowBank] = useState(true);
  const [showTerms, setShowTerms] = useState(true);
  const [showDelivery, setShowDelivery] = useState(true);
  const [showSignature, setShowSignature] = useState(true);
  const [showSeal, setShowSeal] = useState(true);
  const [showStatusStamp, setShowStatusStamp] = useState(true);
  const [images, setImages] = useState<string[]>([]);
  const [template, setTemplate] = useState<PdfTemplateId | "">("");

  const lastDefaults = useRef<{ notes: string; terms: string; delivery: string }>({ notes: "", terms: "", delivery: "" });

  useEffect(() => {
    if (!existing?.q) return;
    const { q, items } = existing;
    setCompanyId(q.company_id); setClientId(q.client_id);
    setSubject(q.subject ?? ""); setContactPerson(q.contact_person ?? "");
    setProjectLocation(q.project_location ?? "");
    setQuoteDate(q.quote_date); setExpiryDate(q.expiry_date ?? ""); setStatus(q.status);
    setNotes(q.notes ?? ""); setTerms(q.terms ?? ""); setDelivery(q.delivery ?? "");
    setAdditionalNote(q.additional_note ?? "");
    setDiscount(Number(q.discount));
    setShowBank(q.show_bank ?? true); setShowTerms(q.show_terms ?? true);
    setShowDelivery(q.show_delivery ?? true); setShowSignature(q.show_signature ?? true); setShowSeal(q.show_seal ?? true);
    setShowStatusStamp(q.show_status_stamp ?? true);
    setImages(q.images ?? []);
    setTemplate(q.pdf_template ?? "");
    setItems(items.length ? items.map((i) => ({ ...i, id: i.id ?? crypto.randomUUID(), amount: Number(i.amount) })) : [blank(0)]);
    lastDefaults.current = { notes: q.notes ?? "", terms: q.terms ?? "", delivery: q.delivery ?? "" };
  }, [existing]);

  useEffect(() => {
    if (!isEdit && companies.length && !companyId) setCompanyId(companies[0].id);
  }, [companies, isEdit, companyId]);

  useEffect(() => {
    if (!companyId) return;
    const c = companies.find((x) => x.id === companyId);
    if (!c) return;
    const nextNotes = c.bank_details ?? "";
    const nextTerms = c.terms_conditions ?? "";
    const nextDelivery = c.delivery_details ?? "";
    const prev = lastDefaults.current;
    setNotes((v) => (v === "" || v === prev.notes ? nextNotes : v));
    setTerms((v) => (v === "" || v === prev.terms ? nextTerms : v));
    setDelivery((v) => (v === "" || v === prev.delivery ? nextDelivery : v));
    lastDefaults.current = { notes: nextNotes, terms: nextTerms, delivery: nextDelivery };
  }, [companyId, companies]);

  const company = companies.find((c) => c.id === companyId);
  const clientOptions = clients.filter((c) => c.company_id === companyId);
  const client = clients.find((c) => c.id === clientId);

  useEffect(() => { if (client && !contactPerson) setContactPerson(client.contact_person ?? ""); }, [client, contactPerson]);

  const priced = items.map((it) => ({ ...it, amount: calcAmount(it) }));
  const subtotal = priced.reduce((s, it) => s + it.amount, 0);
  const total = Math.max(0, Number((subtotal - Number(discount || 0)).toFixed(2)));

  const save = useMutation({
    mutationFn: async () => {
      if (!companyId || !clientId) throw new Error("Company & client required");
      if (priced.every((i) => !i.item_name.trim())) throw new Error("Add at least one item");
      const locParsed = projectLocationSchema.safeParse(projectLocation);
      if (!locParsed.success) throw new Error(locParsed.error.issues[0]?.message ?? "Invalid project location");
      const projectLocationClean = locParsed.data;
      const noteParsed = additionalNoteSchema.safeParse(additionalNote);
      if (!noteParsed.success) throw new Error(noteParsed.error.issues[0]?.message ?? "Invalid additional note");
      const additionalNoteClean = noteParsed.data;

      // Number owned by assign_quote_number BEFORE INSERT trigger on new inserts.
      const payload: Partial<Quote> = {
        company_id: companyId, client_id: clientId,
        ...(isEdit ? { quote_number: existing!.q.quote_number } : {}),
        quote_date: quoteDate, expiry_date: expiryDate || null,
        status, currency: company?.currency_code ?? "SGD",
        subject: subject || null, contact_person: contactPerson || null,
        project_location: projectLocationClean || null,
        subtotal, discount, total,
        notes, terms, delivery, additional_note: additionalNoteClean || null,
        show_bank: showBank, show_terms: showTerms, show_delivery: showDelivery,
        show_signature: showSignature, show_seal: showSeal,
        show_status_stamp: showStatusStamp,
        images,
        pdf_template: template || null,
        updated_at: new Date().toISOString(),
      };
      let qid = existingId;
      if (isEdit) {
        const { error } = await supabase.from("quotes").update(payload).eq("id", existingId!);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("quotes").insert(payload).select().single();
        if (error) throw error;
        qid = (data as Quote).id;
      }
      const rows = priced.filter((i) => i.item_name.trim()).map((i, idx) => ({
        item_name: i.item_name, description: i.description, quantity: i.quantity,
        unit: i.unit || null, unit_price: i.unit_price, discount: i.discount,
        amount: i.amount, notes: i.notes, show_notes: i.show_notes, sort_order: idx,
      }));
      const { error: itemsErr } = await supabase.rpc("replace_quote_items", { _quote_id: qid!, _items: rows });
      if (itemsErr) throw itemsErr;
      return qid!;
    },
    onSuccess: (id) => { toast.success("Quote saved"); qc.invalidateQueries({ queryKey: ["quotes"] }); nav({ to: "/quotes/$id", params: { id } }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const sym = company?.currency_symbol; const pos = company?.symbol_position;


  return (
    <div className="flex flex-col gap-4">
      <div className="space-y-4">
        <Card><CardHeader><CardTitle>Details</CardTitle></CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1"><Label>Company</Label>
              <Select value={companyId} onValueChange={(v) => { setCompanyId(v); setClientId(""); }}>
                <SelectTrigger className="h-11"><SelectValue placeholder="Company" /></SelectTrigger>
                <SelectContent>{companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.company_name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Client</Label>
              <SearchableCombobox
                value={clientId}
                onChange={setClientId}
                options={clientOptions.map((c) => ({ value: c.id, label: c.client_name, hint: c.contact_person ?? c.email ?? undefined }))}
                placeholder="Choose client"
                searchPlaceholder="Search clients…"
                emptyText={clientOptions.length ? "No matching clients." : "No clients for this company yet."}
              />
            </div>
            <div className="space-y-1 md:col-span-2"><Label>Subject</Label><Input className="h-11 text-base" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Kitchen renovation proposal" /></div>
            <div className="space-y-1"><Label>Contact person name</Label><Input className="h-11 text-base" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} placeholder="Attn: …" /></div>
            <div className="space-y-1 md:col-span-2">
              <Label>Project location</Label>
              <Input
                className="h-11 text-base"
                value={projectLocation}
                onChange={(e) => setProjectLocation(e.target.value)}
                placeholder="Site address or location"
                maxLength={PROJECT_LOCATION_MAX}
                aria-invalid={projectLocation.trim().length > PROJECT_LOCATION_MAX}
              />
              <p className="text-xs text-muted-foreground text-right">
                {projectLocation.length}/{PROJECT_LOCATION_MAX}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1"><Label>Quote date</Label><Input className={NUMERIC_CLS} type="date" value={quoteDate} onChange={(e) => setQuoteDate(e.target.value)} /></div>
              <div className="space-y-1"><Label>Expiry date</Label><Input className={NUMERIC_CLS} type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} /></div>
            </div>
            <div className="space-y-1"><Label>Status</Label>
              <Select value={status} onValueChange={(v: Quote["status"]) => setStatus(v)}>
                <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                <SelectContent>{(["Draft", "Sent", "Accepted", "Rejected", "Expired"] as const).map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card><CardHeader><CardTitle>Items</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <div className="hidden md:grid grid-cols-12 gap-2 px-2 text-xs font-medium text-muted-foreground uppercase tracking-wide">
              <div className="col-span-6">Item</div>
              <div className="col-span-1">Qty</div>
              <div className="col-span-2">Rate</div>
              <div className="col-span-1">Disc</div>
              <div className="col-span-1 text-right">Amount</div>
              <div className="col-span-1" />
            </div>
            {items.map((it, idx) => (
              <div key={it.id} className="border rounded-md p-2">
                <div className="grid grid-cols-12 gap-2 items-center">
                  <AutoTextarea className="col-span-12 md:col-span-6" placeholder="Item name" value={it.item_name} onChange={(e) => setItems(items.map((r, i) => i === idx ? { ...r, item_name: e.target.value } : r))} />
                  <Input className={`col-span-4 md:col-span-1 ${NUMERIC_CLS}`} inputMode="decimal" type="number" placeholder="Qty" value={it.quantity || ""} onChange={(e) => setItems(items.map((r, i) => i === idx ? { ...r, quantity: Number(e.target.value) } : r))} />
                  <Input className={`col-span-4 md:col-span-2 ${NUMERIC_CLS}`} inputMode="decimal" type="number" placeholder="Rate" value={it.unit_price || ""} onChange={(e) => setItems(items.map((r, i) => i === idx ? { ...r, unit_price: Number(e.target.value) } : r))} />
                  <Input className={`col-span-4 md:col-span-1 ${NUMERIC_CLS}`} inputMode="decimal" type="number" placeholder="Disc" value={it.discount || ""} onChange={(e) => setItems(items.map((r, i) => i === idx ? { ...r, discount: Number(e.target.value) } : r))} />
                  <div className="col-span-6 md:col-span-1 text-right font-medium">{formatMoney(calcAmount(it), sym, pos)}</div>
                  <div className="col-span-2 md:col-span-1 flex justify-end gap-1">
                    <Button type="button" variant="ghost" size="icon" onClick={() => setItems(items.map((r, i) => i === idx ? { ...r, show_notes: !r.show_notes } : r))}><StickyNote className={`h-4 w-4 ${it.show_notes ? "text-primary" : "text-muted-foreground"}`} /></Button>
                    <Button type="button" variant="ghost" size="icon" onClick={() => setItems(items.filter((_, i) => i !== idx))}><Trash2 className="h-4 w-4 text-rose-600" /></Button>
                  </div>
                </div>
                {it.show_notes && <Textarea className="mt-2" rows={2} placeholder="Extra note" value={it.notes ?? ""} onChange={(e) => setItems(items.map((r, i) => i === idx ? { ...r, notes: e.target.value } : r))} />}
              </div>
            ))}
            <Button type="button" variant="outline" onClick={() => setItems([...items, blank(items.length)])}><Plus className="h-4 w-4 mr-1" /> Add item</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Additional note</CardTitle></CardHeader>
          <CardContent className="space-y-1">
            <Textarea
              rows={4}
              placeholder="Additional note shown after the items on the quote and PDF"
              value={additionalNote}
              onChange={(e) => setAdditionalNote(e.target.value)}
              maxLength={ADDITIONAL_NOTE_MAX}
              aria-invalid={additionalNote.length > ADDITIONAL_NOTE_MAX}
              aria-describedby="quote-additional-note-help"
            />
            <div id="quote-additional-note-help" className="flex justify-between text-xs">
              {additionalNote.length > ADDITIONAL_NOTE_MAX ? (
                <span className="text-destructive">
                  Additional note must be {ADDITIONAL_NOTE_MAX.toLocaleString()} characters or less.
                </span>
              ) : (
                <span className="text-muted-foreground">Optional. Multi-line text supported.</span>
              )}
              <span className={additionalNote.length > ADDITIONAL_NOTE_MAX ? "text-destructive" : "text-muted-foreground"}>
                {additionalNote.length}/{ADDITIONAL_NOTE_MAX}
              </span>
            </div>
          </CardContent>
        </Card>



        <div className="grid gap-3 md:grid-cols-3">
          <div className="space-y-1"><Label>Bank details / Notes</Label><Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          <div className="space-y-1"><Label>Terms & conditions</Label><Textarea rows={3} value={terms} onChange={(e) => setTerms(e.target.value)} /></div>
          <div className="space-y-1"><Label>Delivery details</Label><Textarea rows={3} value={delivery} onChange={(e) => setDelivery(e.target.value)} /></div>
        </div>

        <DocImagesUploader images={images} onChange={setImages} />

        <Card>
          <CardHeader><CardTitle>Show on PDF</CardTitle></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            <ToggleRow label="Bank details" checked={showBank} onChange={setShowBank} />
            <ToggleRow label="Terms & conditions" checked={showTerms} onChange={setShowTerms} />
            <ToggleRow label="Delivery details" checked={showDelivery} onChange={setShowDelivery} />
            <ToggleRow label="Signature" checked={showSignature} onChange={setShowSignature} />
            <ToggleRow label="Company seal" checked={showSeal} onChange={setShowSeal} />
            <ToggleRow label="Status stamp" checked={showStatusStamp} onChange={setShowStatusStamp} />
          </CardContent>
        </Card>

      </div>

      <div className="space-y-4 w-full">
        <Card><CardHeader><CardTitle>Totals</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span>{formatMoney(subtotal, sym, pos)}</span></div>
            <div className="flex items-center justify-between gap-2"><Label>Discount</Label><Input className="w-32 h-11 text-base" inputMode="decimal" type="number" value={discount || ""} onChange={(e) => setDiscount(Number(e.target.value))} /></div>
            <div className="border-t pt-2 flex justify-between font-semibold text-base"><span>Total</span><span>{formatMoney(total, sym, pos)}</span></div>
            <div className="space-y-2 pt-2">
              <Label>PDF template</Label>
              <Select
                value={template || "__default"}
                onValueChange={(v) => setTemplate(v === "__default" ? "" : (v as PdfTemplateId))}
              >
                <SelectTrigger><SelectValue placeholder="Select template" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__default">Company default</SelectItem>
                  {Object.values(TEMPLATES).map((t) => (
                    <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={() => save.mutate()} disabled={save.isPending} className="w-full">{save.isPending ? "Saving…" : "Save quote"}</Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ToggleRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-md border p-3 cursor-pointer">
      <span className="text-sm">{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}
