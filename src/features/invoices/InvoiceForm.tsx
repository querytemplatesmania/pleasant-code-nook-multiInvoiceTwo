import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";


import { supabase } from "@/integrations/supabase/client";
import type { Company, Client, Invoice, InvoiceItem, PdfTemplateId } from "@/lib/db";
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
import { Trash2, Plus, GripVertical, StickyNote } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { formatMoney } from "@/lib/format";
import { TEMPLATES } from "@/features/pdf/templates";

type ItemRow = Omit<InvoiceItem, "id" | "invoice_id" | "amount"> & { id?: string; amount: number };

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


const blankItem = (order: number): ItemRow => ({
  item_name: "", description: null, quantity: 1, unit: "", unit_price: 0, discount: 0,
  amount: 0, notes: null, show_notes: false, sort_order: order,
});

function calcAmount(it: ItemRow) {
  const gross = Number(it.quantity || 0) * Number(it.unit_price || 0);
  const afterDisc = gross - Number(it.discount || 0);
  return Math.max(0, Number(afterDisc.toFixed(2)));
}

export function InvoiceForm({ existingId }: { existingId?: string }) {
  const qc = useQueryClient();
  const nav = useNavigate();
  const isEdit = !!existingId;

  const { data: companies = [] } = useQuery({
    queryKey: ["companies"],
    queryFn: async () => (await supabase.from("companies").select("*").order("company_name")).data as Company[],
  });
  const { data: clients = [] } = useQuery({
    queryKey: ["clients"],
    queryFn: async () => (await supabase.from("clients").select("*").is("deleted_at", null)).data as Client[],
  });
  const { data: existing } = useQuery({
    queryKey: ["invoice", existingId],
    enabled: isEdit,
    queryFn: async () => {
      const [{ data: inv }, { data: items }] = await Promise.all([
        supabase.from("invoices").select("*").eq("id", existingId!).single(),
        supabase.from("invoice_items").select("*").eq("invoice_id", existingId!).order("sort_order"),
      ]);
      return { inv: inv as Invoice, items: (items ?? []) as InvoiceItem[] };
    },
  });

  const [companyId, setCompanyId] = useState("");
  const [clientId, setClientId] = useState("");
  const [subject, setSubject] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [projectLocation, setProjectLocation] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [terms, setTerms] = useState("");
  const [delivery, setDelivery] = useState("");
  const [additionalNote, setAdditionalNote] = useState("");
  const [discount, setDiscount] = useState(0);
  const [items, setItems] = useState<ItemRow[]>([blankItem(0)]);
  const [showBank, setShowBank] = useState(true);
  const [showTerms, setShowTerms] = useState(true);
  const [showDelivery, setShowDelivery] = useState(true);
  const [showSignature, setShowSignature] = useState(true);
  const [showSeal, setShowSeal] = useState(true);
  const [showStatusStamp, setShowStatusStamp] = useState(true);
  const [images, setImages] = useState<string[]>([]);
  const [template, setTemplate] = useState<PdfTemplateId | "">("");

  useEffect(() => {
    if (!existing?.inv) return;
    const { inv, items: its } = existing;
    setCompanyId(inv.company_id); setClientId(inv.client_id);
    setSubject(inv.subject ?? ""); setContactPerson(inv.contact_person ?? "");
    setProjectLocation(inv.project_location ?? "");
    setInvoiceDate(inv.invoice_date); setDueDate(inv.due_date ?? "");
    setNotes(inv.notes ?? ""); setTerms(inv.terms ?? ""); setDelivery(inv.delivery ?? "");
    setAdditionalNote(inv.additional_note ?? "");
    setDiscount(Number(inv.discount));
    setShowBank(inv.show_bank ?? true); setShowTerms(inv.show_terms ?? true);
    setShowDelivery(inv.show_delivery ?? true); setShowSignature(inv.show_signature ?? true); setShowSeal(inv.show_seal ?? true);
    setShowStatusStamp(inv.show_status_stamp ?? true);
    setImages(inv.images ?? []);
    setTemplate(inv.pdf_template ?? "");
    setItems(its.length ? its.map((i) => ({ ...i, amount: Number(i.amount) })) : [blankItem(0)]);
  }, [existing]);

  useEffect(() => {
    if (!isEdit && companies.length && !companyId) setCompanyId(companies[0].id);
  }, [companies, isEdit, companyId]);

  useEffect(() => {
    if (isEdit || !companyId) return;
    const c = companies.find((x) => x.id === companyId);
    if (!c) return;
    setNotes((v) => v || c.bank_details || "");
    setTerms((v) => v || c.terms_conditions || "");
    setDelivery((v) => v || c.delivery_details || "");
  }, [companyId, companies, isEdit]);

  const company = companies.find((c) => c.id === companyId);
  const clientOptions = clients.filter((c) => c.company_id === companyId);
  const client = clients.find((c) => c.id === clientId);

  useEffect(() => {
    if (client && !contactPerson) setContactPerson(client.contact_person ?? "");
  }, [client, contactPerson]);

  const priced = items.map((it) => ({ ...it, amount: calcAmount(it) }));
  const subtotal = priced.reduce((s, it) => s + it.amount, 0);
  const total = Math.max(0, Number((subtotal - Number(discount || 0)).toFixed(2)));

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = items.findIndex((i, idx) => (i.id ?? String(idx)) === e.active.id);
    const to = items.findIndex((i, idx) => (i.id ?? String(idx)) === e.over!.id);
    setItems(arrayMove(items, from, to).map((i, idx) => ({ ...i, sort_order: idx })));
  };

  const save = useMutation({
    mutationFn: async (action: "draft" | "sent" | "paid") => {
      if (!companyId) throw new Error("Choose a company");
      if (!clientId) throw new Error("Choose a client");
      if (priced.length === 0 || priced.every((i) => !i.item_name.trim())) throw new Error("Add at least one item");
      const locParsed = projectLocationSchema.safeParse(projectLocation);
      if (!locParsed.success) throw new Error(locParsed.error.issues[0]?.message ?? "Invalid project location");
      const projectLocationClean = locParsed.data;
      const noteParsed = additionalNoteSchema.safeParse(additionalNote);
      if (!noteParsed.success) throw new Error(noteParsed.error.issues[0]?.message ?? "Invalid additional note");
      const additionalNoteClean = noteParsed.data;

      // On new-invoice inserts we let the assign_invoice_number BEFORE INSERT
      // trigger own the sequence — a failed insert no longer burns a number.
      const payload: Partial<Invoice> = {
        company_id: companyId, client_id: clientId,
        ...(isEdit ? { invoice_number: existing!.inv.invoice_number } : {}),
        invoice_date: invoiceDate, due_date: dueDate || null,
        status: action === "draft" ? "Draft" : action === "sent" ? "Sent" : "Paid",
        currency: company?.currency_code ?? "SGD",
        subject: subject || null,
        contact_person: contactPerson || null,
        project_location: projectLocationClean || null,
        subtotal, discount, total,
        // paid_amount / balance_due / status(when Paid) are recomputed server-side
        // via recalc_invoice() below, so payments stay authoritative.
        notes, terms, delivery, additional_note: additionalNoteClean || null,
        show_bank: showBank, show_terms: showTerms, show_delivery: showDelivery,
        show_signature: showSignature, show_seal: showSeal,
        show_status_stamp: showStatusStamp,
        images,
        pdf_template: template || null,
        updated_at: new Date().toISOString(),
      };
      let invoiceId = existingId;
      if (isEdit) {
        const { error } = await supabase.from("invoices").update(payload).eq("id", existingId!);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("invoices").insert(payload).select().single();
        if (error) throw error;
        invoiceId = (data as Invoice).id;
      }
      const rows = priced
        .filter((i) => i.item_name.trim())
        .map((i, idx) => ({
          item_name: i.item_name, description: i.description, quantity: i.quantity,
          unit: i.unit || null, unit_price: i.unit_price, discount: i.discount,
          amount: i.amount, notes: i.notes, show_notes: i.show_notes, sort_order: idx,
        }));
      const { error: itemsErr } = await supabase.rpc("replace_invoice_items", { _invoice_id: invoiceId!, _items: rows });
      if (itemsErr) throw itemsErr;
      // If "Mark paid" was requested, insert a payment for the outstanding balance
      // so the totals trigger owns paid_amount/balance_due/status.
      if (action === "paid") {
        const { data: sums } = await supabase.from("payments").select("amount").eq("invoice_id", invoiceId!);
        const paidSoFar = (sums ?? []).reduce((s, p) => s + Number(p.amount || 0), 0);
        const outstanding = Math.max(0, Number((total - paidSoFar).toFixed(2)));
        if (outstanding > 0) {
          const { error: payErr } = await supabase.from("payments").insert({
            invoice_id: invoiceId!, amount: outstanding, payment_method: "Bank",
            payment_date: new Date().toISOString().slice(0, 10),
            remarks: "Auto: marked paid on save",
          });
          if (payErr) throw payErr;
        }
      }
      // Recompute paid_amount / balance_due / status from payments now that the
      // invoice total may have changed on edit.
      const { error: recalcErr } = await supabase.rpc("recalc_invoice", { _invoice_id: invoiceId! });
      if (recalcErr) throw recalcErr;
      return invoiceId!;
    },
    onSuccess: (id) => {
      toast.success("Invoice saved");
      qc.invalidateQueries({ queryKey: ["invoices"] });
      qc.invalidateQueries({ queryKey: ["invoice", id] });
      nav({ to: "/invoices/$id", params: { id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const sym = company?.currency_symbol; const pos = company?.symbol_position;


  return (
    <div className="flex flex-col gap-4">
      <div className="space-y-4">
        <Card>
          <CardHeader><CardTitle>Details</CardTitle></CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <Label>Company</Label>
              <Select value={companyId} onValueChange={(v) => { setCompanyId(v); setClientId(""); }}>
                <SelectTrigger className="h-11"><SelectValue placeholder="Company" /></SelectTrigger>
                <SelectContent>{companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.company_name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Client</Label>
              <SearchableCombobox
                value={clientId}
                onChange={setClientId}
                options={clientOptions.map((c) => ({ value: c.id, label: c.client_name, hint: c.contact_person ?? c.email ?? undefined }))}
                placeholder="Choose client"
                searchPlaceholder="Search clients…"
                emptyText={clientOptions.length ? "No matching clients." : "No clients for this company yet."}
              />
              {client?.address && <p className="text-xs text-muted-foreground pt-1 whitespace-pre-line">{client.address}</p>}
            </div>
            <div className="space-y-1 md:col-span-2"><Label>Subject</Label><Input className="h-11 text-base" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Website redesign — Phase 1" /></div>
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
              <div className="space-y-1"><Label>Invoice date</Label><Input className={NUMERIC_CLS} type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} /></div>
              <div className="space-y-1"><Label>Due date</Label><Input className={NUMERIC_CLS} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Items</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <div className="hidden md:flex items-start gap-2 px-2 text-xs font-medium text-muted-foreground uppercase tracking-wide">
              <div className="w-4" />
              <div className="flex-1 grid grid-cols-12 gap-2">
                <div className="col-span-6">Item</div>
                <div className="col-span-1">Qty</div>
                <div className="col-span-2">Rate</div>
                <div className="col-span-1">Disc</div>
                <div className="col-span-1 text-right">Amount</div>
                <div className="col-span-1" />
              </div>
            </div>
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={items.map((i, idx) => i.id ?? String(idx))} strategy={verticalListSortingStrategy}>
                {items.map((it, idx) => (
                  <SortableRow key={it.id ?? idx} id={it.id ?? String(idx)}>
                    <div className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-12 md:col-span-6">
                        <AutoTextarea placeholder="Item name" value={it.item_name} onChange={(e) => setItems(items.map((r, i) => i === idx ? { ...r, item_name: e.target.value } : r))} />
                      </div>
                      <div className="col-span-4 md:col-span-1"><Input className={NUMERIC_CLS} inputMode="decimal" type="number" step="0.01" placeholder="Qty" value={it.quantity || ""} onChange={(e) => setItems(items.map((r, i) => i === idx ? { ...r, quantity: Number(e.target.value) } : r))} /></div>
                      <div className="col-span-4 md:col-span-2"><Input className={NUMERIC_CLS} inputMode="decimal" type="number" step="0.01" placeholder="Rate" value={it.unit_price || ""} onChange={(e) => setItems(items.map((r, i) => i === idx ? { ...r, unit_price: Number(e.target.value) } : r))} /></div>
                      <div className="col-span-4 md:col-span-1"><Input className={NUMERIC_CLS} inputMode="decimal" type="number" step="0.01" placeholder="Disc" value={it.discount || ""} onChange={(e) => setItems(items.map((r, i) => i === idx ? { ...r, discount: Number(e.target.value) } : r))} /></div>
                      <div className="col-span-6 md:col-span-1 text-right font-medium">{formatMoney(calcAmount(it), sym, pos)}</div>
                      <div className="col-span-2 md:col-span-1 flex justify-end gap-1">
                        <Button type="button" variant="ghost" size="icon" title="Toggle notes"
                          onClick={() => setItems(items.map((r, i) => i === idx ? { ...r, show_notes: !r.show_notes } : r))}>
                          <StickyNote className={`h-4 w-4 ${it.show_notes ? "text-primary" : "text-muted-foreground"}`} />
                        </Button>
                        <Button type="button" variant="ghost" size="icon" onClick={() => setItems(items.filter((_, i) => i !== idx))}><Trash2 className="h-4 w-4 text-rose-600" /></Button>
                      </div>
                    </div>
                    {it.show_notes && (
                      <Textarea className="mt-2" rows={2} placeholder="Extra note shown on PDF" value={it.notes ?? ""} onChange={(e) => setItems(items.map((r, i) => i === idx ? { ...r, notes: e.target.value } : r))} />
                    )}
                  </SortableRow>
                ))}
              </SortableContext>
            </DndContext>
            <Button type="button" variant="outline" onClick={() => setItems([...items, blankItem(items.length)])}><Plus className="h-4 w-4 mr-1" /> Add item</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Additional note</CardTitle></CardHeader>
          <CardContent className="space-y-1">
            <Textarea
              rows={4}
              placeholder="Additional note shown after the items on the invoice and PDF"
              value={additionalNote}
              onChange={(e) => setAdditionalNote(e.target.value)}
              maxLength={ADDITIONAL_NOTE_MAX}
              aria-invalid={additionalNote.length > ADDITIONAL_NOTE_MAX}
              aria-describedby="invoice-additional-note-help"
            />
            <div id="invoice-additional-note-help" className="flex justify-between text-xs">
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
        <Card>
          <CardHeader><CardTitle>Totals</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <Row label="Subtotal" value={formatMoney(subtotal, sym, pos)} />
            <div className="flex items-center justify-between gap-2"><Label>Discount</Label><Input className="w-32 h-11 text-base" inputMode="decimal" type="number" step="0.01" value={discount || ""} onChange={(e) => setDiscount(Number(e.target.value))} /></div>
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
            <div className="pt-2 flex flex-col gap-2">
              <Button onClick={() => save.mutate("draft")} disabled={save.isPending} variant="outline">Save draft</Button>
              <Button onClick={() => save.mutate("sent")} disabled={save.isPending}>Save & mark sent</Button>
              {isEdit && <Button onClick={() => save.mutate("paid")} disabled={save.isPending} variant="secondary">Mark as paid</Button>}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between"><span className="text-muted-foreground">{label}</span><span className="font-medium">{value}</span></div>;
}

function ToggleRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-md border p-3 cursor-pointer">
      <span className="text-sm">{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

function SortableRow({ id, children }: { id: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id });
  const style = { transform: CSS.Transform.toString(transform), transition };
  return (
    <div ref={setNodeRef} style={style} className="border rounded-md p-2 bg-background">
      <div className="flex items-start gap-2">
        <button type="button" {...attributes} {...listeners} className="cursor-grab pt-2 text-muted-foreground"><GripVertical className="h-4 w-4" /></button>
        <div className="flex-1">{children}</div>
      </div>
    </div>
  );
}

export type { ItemRow };
