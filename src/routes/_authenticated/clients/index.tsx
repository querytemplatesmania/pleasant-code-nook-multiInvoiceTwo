import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Plus, Search, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { Client, Company } from "@/lib/db";
import { DataPagination, DEFAULT_PAGE_SIZE } from "@/components/data-pagination";

export const Route = createFileRoute("/_authenticated/clients/")({
  component: ClientsList,
});

function escOr(s: string) { return s.replace(/[,()]/g, " "); }
function useDebounced<T>(value: T, delay = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), delay); return () => clearTimeout(t); }, [value, delay]);
  return v;
}

function ClientsList() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [companyFilter, setCompanyFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const qDeb = useDebounced(q.trim());
  useEffect(() => { setPage(1); }, [qDeb, companyFilter, pageSize]);

  const { data: companies = [] } = useQuery({
    queryKey: ["companies"],
    queryFn: async () => (await supabase.from("companies").select("*").order("company_name")).data as Company[],
  });

  const { data: paged = { rows: [] as Client[], total: 0 }, isLoading } = useQuery({
    queryKey: ["clients-page", { qDeb, companyFilter, page, pageSize }],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = supabase.from("clients").select("*", { count: "exact" }).is("deleted_at", null).order("created_at", { ascending: false });
      if (companyFilter !== "all") query = query.eq("company_id", companyFilter);
      if (qDeb) {
        const s = escOr(qDeb);
        query = query.or(`client_name.ilike.%${s}%,email.ilike.%${s}%,phone.ilike.%${s}%`);
      }
      const from = (page - 1) * pageSize;
      const { data, error, count } = await query.range(from, from + pageSize - 1);
      if (error) throw error;
      return { rows: (data ?? []) as Client[], total: count ?? 0 };
    },
  });
  const pages = Math.max(1, Math.ceil(paged.total / pageSize));


  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("clients").update({ deleted_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Client removed"); qc.invalidateQueries({ queryKey: ["clients"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Clients</h1>
          <p className="text-sm text-muted-foreground">Everyone you invoice.</p>
        </div>
        <ClientDialog companies={companies}>
          <Button><Plus className="h-4 w-4 mr-1" /> New client</Button>
        </ClientDialog>
      </div>
      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-4 w-4 absolute left-2.5 top-3.5 text-muted-foreground" />
              <Input placeholder="Search clients…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} className="pl-8 h-11 text-base" />
            </div>
            <Select value={companyFilter} onValueChange={(v) => { setCompanyFilter(v); setPage(1); }}>
              <SelectTrigger className="w-full sm:w-[220px] h-11"><SelectValue placeholder="Company" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All companies</SelectItem>
                {companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.company_name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Client</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && <TableRow><TableCell colSpan={6}>Loading…</TableCell></TableRow>}
                {!isLoading && paged.total === 0 && (
                  <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">No clients{q ? " match." : " yet."}</TableCell></TableRow>
                )}
                {paged.rows.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.client_name}</TableCell>
                    <TableCell>{companies.find((cm) => cm.id === c.company_id)?.company_name ?? "-"}</TableCell>
                    <TableCell>{c.contact_person ?? "-"}</TableCell>
                    <TableCell>{c.email ?? "-"}</TableCell>
                    <TableCell>{c.phone ?? "-"}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <ClientDialog companies={companies} existing={c}>
                          <Button variant="ghost" size="icon"><Pencil className="h-4 w-4" /></Button>
                        </ClientDialog>
                        <AlertDialog>
                          <AlertDialogTrigger asChild><Button variant="ghost" size="icon"><Trash2 className="h-4 w-4 text-rose-600" /></Button></AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Remove this client?</AlertDialogTitle>
                              <AlertDialogDescription>The client will be hidden from lists. Existing invoices are kept.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => del.mutate(c.id)}>Remove</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <DataPagination page={Math.min(page, pages)} pages={pages} total={paged.total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        </CardContent>
      </Card>
    </div>
  );
}

function ClientDialog({ companies, existing, children }: { companies: Company[]; existing?: Client; children: React.ReactNode }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Partial<Client>>(
    existing ?? {
      company_id: companies[0]?.id ?? "",
      client_name: "", contact_person: "", email: "", phone: "", address: "", postal_code: "", notes: "",
    }
  );

  const save = useMutation({
    mutationFn: async () => {
      const name = (form.client_name ?? "").trim();
      if (!name) throw new Error("Client name required");
      if (!form.company_id) throw new Error("Select a company");
      // Duplicate check: same company, same name (case-insensitive), not soft-deleted.
      const { data: dupes, error: dupErr } = await supabase
        .from("clients")
        .select("id")
        .eq("company_id", form.company_id)
        .ilike("client_name", name)
        .is("deleted_at", null);
      if (dupErr) throw dupErr;
      const conflict = (dupes ?? []).find((r) => r.id !== existing?.id);
      if (conflict) throw new Error(`A client named "${name}" already exists for this company.`);
      const payload = { ...form, client_name: name, updated_at: new Date().toISOString() };
      if (existing) {
        const { error } = await supabase.from("clients").update(payload).eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("clients").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(existing ? "Client updated" : "Client added");
      qc.invalidateQueries({ queryKey: ["clients"] });
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => {
      setOpen(o);
      if (!existing) {
        setForm({
          company_id: companies[0]?.id ?? "",
          client_name: "", contact_person: "", email: "", phone: "", address: "", postal_code: "", notes: "",
        });
      }
    }}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{existing ? "Edit client" : "New client"}</DialogTitle></DialogHeader>
        {companies.length === 0 ? (
          <div className="text-sm text-muted-foreground">
            Create a company first — <Link to="/companies" className="underline">go to Companies</Link>.
          </div>
        ) : (
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
            <div className="space-y-1">
              <Label>Company</Label>
              <Select value={form.company_id} onValueChange={(v) => setForm({ ...form, company_id: v })}>
                <SelectTrigger><SelectValue placeholder="Choose company" /></SelectTrigger>
                <SelectContent>{companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.company_name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Client name *</Label><Input value={form.client_name ?? ""} onChange={(e) => setForm({ ...form, client_name: e.target.value })} required /></div>
            <div className="space-y-1"><Label>Contact person</Label><Input value={form.contact_person ?? ""} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1"><Label>Email</Label><Input type="email" value={form.email ?? ""} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
              <div className="space-y-1"><Label>Phone</Label><Input value={form.phone ?? ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            </div>
            <div className="space-y-1"><Label>Address</Label><Textarea rows={2} value={form.address ?? ""} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
            <div className="space-y-1"><Label>Postal code</Label><Input value={form.postal_code ?? ""} onChange={(e) => setForm({ ...form, postal_code: e.target.value })} /></div>
            <div className="space-y-1"><Label>Notes</Label><Textarea rows={2} value={form.notes ?? ""} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save"}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
