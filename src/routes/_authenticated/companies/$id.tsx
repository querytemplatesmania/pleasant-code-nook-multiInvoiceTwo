import { createFileRoute, useNavigate, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { Company } from "@/lib/db";
import { ArrowLeft, Upload } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { TemplatePicker } from "@/features/pdf/TemplateThumbnail";

const NEW = "new";

function CompanyForm({ id }: { id: string }) {
  const isNew = id === NEW;
  const nav = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();

  const { data: existing } = useQuery({
    queryKey: ["company", id],
    enabled: !isNew,
    queryFn: async () => {
      const { data, error } = await supabase.from("companies").select("*").eq("id", id).single();
      if (error) throw error;
      return data as Company;
    },
  });

  const [form, setForm] = useState<Partial<Company>>({
    company_name: "", uen: "", email: "", phone: "", address: "", postal_code: "",
    
    invoice_prefix: "INV-", quote_prefix: "QT-",
    currency_code: "SGD", currency_symbol: "$", symbol_position: "before",
    bank_details: "", terms_conditions: "", delivery_details: "",
    logo_url: null, signature_url: null, seal_url: null,
  });
  const [previews, setPreviews] = useState<{ logo?: string; signature?: string; seal?: string }>({});

  const extractPath = (url: string | null | undefined) => {
    if (!url) return null;
    const m = url.match(/company-assets\/([^?]+)/);
    if (m) return decodeURIComponent(m[1]);
    // Fall back: treat as a bare storage path
    if (!/^https?:\/\//i.test(url)) return url.replace(/^\/+/, "");
    return null;
  };

  useEffect(() => {
    if (!existing) return;
    setForm(existing);
    let cancelled = false;
    (async () => {
      const kinds: Array<["logo" | "signature" | "seal", string | null]> = [
        ["logo", existing.logo_url], ["signature", existing.signature_url], ["seal", existing.seal_url],
      ];
      const next: { logo?: string; signature?: string; seal?: string } = {};
      for (const [kind, url] of kinds) {
        const path = extractPath(url);
        if (!path) continue;
        const { data, error } = await supabase.storage.from("company-assets").createSignedUrl(path, 60 * 60);
        if (error) { console.warn(`Failed to sign ${kind}:`, error.message); continue; }
        if (data?.signedUrl) next[kind] = data.signedUrl;
      }
      if (!cancelled) setPreviews((p) => ({ ...p, ...next }));
    })();
    return () => { cancelled = true; };
  }, [existing]);

  const set = <K extends keyof Company>(k: K, v: Company[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = useMutation({
    mutationFn: async () => {
      if (!form.company_name?.trim()) throw new Error("Company name is required");
      const payload = { ...form, user_id: user!.id, updated_at: new Date().toISOString() };
      if (isNew) {
        const { data, error } = await supabase.from("companies").insert(payload).select().single();
        if (error) throw error;
        return data as Company;
      }
      const { data, error } = await supabase.from("companies").update(payload).eq("id", id).select().single();
      if (error) throw error;
      return data as Company;
    },
    onSuccess: (c) => {
      toast.success("Saved");
      qc.invalidateQueries({ queryKey: ["companies"] });
      qc.invalidateQueries({ queryKey: ["company", c.id] });
      nav({ to: "/companies" });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const upload = async (kind: "logo" | "signature" | "seal", file: File) => {
    // Show local preview immediately so the user sees the picked image.
    const localUrl = URL.createObjectURL(file);
    setPreviews((p) => ({ ...p, [kind]: localUrl }));
    const path = `${user!.id}/${kind}-${Date.now()}-${file.name}`;
    const { error } = await supabase.storage.from("company-assets").upload(path, file, { upsert: true });
    if (error) return toast.error(error.message);
    const { data: signed } = await supabase.storage.from("company-assets").createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
    const url = signed?.signedUrl ?? null;
    if (kind === "logo") set("logo_url", url);
    if (kind === "signature") set("signature_url", url);
    if (kind === "seal") set("seal_url", url);
    if (url) setPreviews((p) => ({ ...p, [kind]: url }));
    toast.success("Uploaded");
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="icon"><Link to="/companies"><ArrowLeft className="h-4 w-4" /></Link></Button>
        <h1 className="text-2xl font-bold">{isNew ? "New company" : form.company_name}</h1>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Basics</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Field label="Company name *"><Input value={form.company_name ?? ""} onChange={(e) => set("company_name", e.target.value)} required /></Field>
            <Field label="UEN"><Input value={form.uen ?? ""} onChange={(e) => set("uen", e.target.value)} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Email"><Input type="email" value={form.email ?? ""} onChange={(e) => set("email", e.target.value)} /></Field>
              <Field label="Phone"><Input value={form.phone ?? ""} onChange={(e) => set("phone", e.target.value)} /></Field>
            </div>
            <Field label="Address"><Textarea rows={2} value={form.address ?? ""} onChange={(e) => set("address", e.target.value)} /></Field>
            <Field label="Postal code"><Input value={form.postal_code ?? ""} onChange={(e) => set("postal_code", e.target.value)} /></Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Numbering & currency</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Invoice prefix"><Input value={form.invoice_prefix ?? ""} onChange={(e) => set("invoice_prefix", e.target.value)} /></Field>
              <Field label="Quote prefix"><Input value={form.quote_prefix ?? ""} onChange={(e) => set("quote_prefix", e.target.value)} /></Field>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Field label="Currency"><Input value={form.currency_code ?? ""} onChange={(e) => set("currency_code", e.target.value)} /></Field>
              <Field label="Symbol"><Input value={form.currency_symbol ?? ""} onChange={(e) => set("currency_symbol", e.target.value)} /></Field>
              <Field label="Position">
                <Select value={form.symbol_position ?? "before"} onValueChange={(v: "before" | "after") => set("symbol_position", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="before">Before</SelectItem><SelectItem value="after">After</SelectItem></SelectContent>
                </Select>
              </Field>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Branding</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-3 gap-4">
            {(["logo", "signature", "seal"] as const).map((kind) => {
              const stored = kind === "logo" ? form.logo_url : kind === "signature" ? form.signature_url : form.seal_url;
              const storedHttp = stored && /^https?:\/\//i.test(stored) ? stored : null;
              const url = previews[kind] ?? storedHttp ?? null;
              return (
                <div key={kind} className="space-y-2">
                  <Label className="capitalize">{kind}</Label>
                  <div className="border rounded-md p-2 h-24 flex items-center justify-center bg-muted/30 overflow-hidden">
                    {url ? <img src={url} alt={kind} className="max-h-full max-w-full object-contain" /> : <Upload className="h-6 w-6 text-muted-foreground" />}
                  </div>
                  <Input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(kind, f); }} />
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Defaults</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Field label="Bank details"><Textarea rows={3} value={form.bank_details ?? ""} onChange={(e) => set("bank_details", e.target.value)} /></Field>
            <Field label="Terms & conditions"><Textarea rows={3} value={form.terms_conditions ?? ""} onChange={(e) => set("terms_conditions", e.target.value)} /></Field>
            <Field label="Delivery details"><Textarea rows={3} value={form.delivery_details ?? ""} onChange={(e) => set("delivery_details", e.target.value)} /></Field>
            <Field label="Default PDF template">
              <TemplatePicker
                value={form.pdf_template ?? "classic"}
                onChange={(v: string) => set("pdf_template", v as Company["pdf_template"])}
              />
            </Field>
          </CardContent>
        </Card>

        <div className="lg:col-span-2 flex justify-end gap-2">
          <Button asChild variant="outline"><Link to="/companies">Cancel</Link></Button>
          <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save company"}</Button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1"><Label>{label}</Label>{children}</div>;
}

export const Route = createFileRoute("/_authenticated/companies/$id")({
  component: () => {
    const { id } = useParams({ from: "/_authenticated/companies/$id" });
    return <CompanyForm id={id} />;
  },
});
