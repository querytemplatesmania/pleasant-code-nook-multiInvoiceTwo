import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Company } from "@/lib/db";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Search, Pencil, Trash2, Copy } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { DataPagination, DEFAULT_PAGE_SIZE } from "@/components/data-pagination";

export const Route = createFileRoute("/_authenticated/companies/")({
  component: CompaniesList,
});

function escOr(s: string) { return s.replace(/[,()]/g, " "); }
function useDebounced<T>(value: T, delay = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), delay); return () => clearTimeout(t); }, [value, delay]);
  return v;
}

function CompaniesList() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const qDeb = useDebounced(q.trim());
  useEffect(() => { setPage(1); }, [qDeb, pageSize]);

  const { data: paged = { rows: [] as Company[], total: 0 }, isLoading } = useQuery({
    queryKey: ["companies-page", { qDeb, page, pageSize }],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = supabase.from("companies").select("*", { count: "exact" }).order("created_at", { ascending: false });
      if (qDeb) {
        const s = escOr(qDeb);
        query = query.or(`company_name.ilike.%${s}%,uen.ilike.%${s}%,email.ilike.%${s}%`);
      }
      const from = (page - 1) * pageSize;
      const { data, error, count } = await query.range(from, from + pageSize - 1);
      if (error) throw error;
      return { rows: (data ?? []) as Company[], total: count ?? 0 };
    },
  });
  const pages = Math.max(1, Math.ceil(paged.total / pageSize));


  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("companies").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Company deleted"); qc.invalidateQueries({ queryKey: ["companies"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const duplicate = useMutation({
    mutationFn: async (c: Company) => {
      const { id: _id, created_at: _c, updated_at: _u, invoice_prefix: _ip, quote_prefix: _qp, ...rest } = c;
      // Prefixes intentionally reset to defaults so numbering doesn't collide with the source company.
      const { error } = await supabase.from("companies").insert({
        ...rest,
        company_name: c.company_name + " (Copy)",
        invoice_prefix: "INV-",
        quote_prefix: "QT-",
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Duplicated"); qc.invalidateQueries({ queryKey: ["companies"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Companies</h1>
          <p className="text-sm text-muted-foreground">Your businesses & their branding.</p>
        </div>
        <Button asChild><Link to="/companies/$id" params={{ id: "new" }}><Plus className="h-4 w-4 mr-1" /> New company</Link></Button>
      </div>
      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="relative sm:max-w-sm">
            <Search className="h-4 w-4 absolute left-2.5 top-3.5 text-muted-foreground" />
            <Input placeholder="Search companies…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} className="pl-8 h-11 text-base" />
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Company</TableHead>
                  <TableHead>UEN</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Prefix</TableHead>
                  <TableHead>Currency</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && <TableRow><TableCell colSpan={6}>Loading…</TableCell></TableRow>}
                {!isLoading && paged.total === 0 && (
                  <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">No companies yet.</TableCell></TableRow>
                )}
                {paged.rows.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-3">
                        {c.logo_url && <img src={c.logo_url} alt="" className="h-8 w-8 rounded object-cover border" />}
                        <div>
                          <div>{c.company_name}</div>
                          <div className="text-xs text-muted-foreground">{c.phone}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{c.uen ?? "-"}</TableCell>
                    <TableCell>{c.email ?? "-"}</TableCell>
                    <TableCell><span className="font-mono text-xs">{c.invoice_prefix}</span></TableCell>
                    <TableCell>{c.currency_code}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button asChild variant="ghost" size="icon"><Link to="/companies/$id" params={{ id: c.id }}><Pencil className="h-4 w-4" /></Link></Button>
                        <Button variant="ghost" size="icon" onClick={() => duplicate.mutate(c)}><Copy className="h-4 w-4" /></Button>
                        <DeleteCompanyDialog company={c} onConfirm={() => del.mutate(c.id)} />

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

function DeleteCompanyDialog({ company, onConfirm }: { company: Company; onConfirm: () => void }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const matches = typed.trim() === company.company_name.trim();
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setTyped(""); }}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon"><Trash2 className="h-4 w-4 text-rose-600" /></Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this company?</DialogTitle>
          <DialogDescription>
            All clients, invoices, quotes, and payments for <span className="font-semibold">{company.company_name}</span> will be deleted. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label>Type the company name to confirm</Label>
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={company.company_name} autoFocus />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="destructive" disabled={!matches} onClick={() => { onConfirm(); setOpen(false); }}>
            Delete company
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

