import { createFileRoute, Link } from "@tanstack/react-router";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Company, Client, Invoice, InvoiceStatus } from "@/lib/db";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Plus, Search, Eye, Pencil, Copy, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { DataPagination, DEFAULT_PAGE_SIZE } from "@/components/data-pagination";
import { formatDate, formatMoney, deriveInvoiceStatus } from "@/lib/format";

const invoicesSearchSchema = z.object({
  status: fallback(z.string(), "all").default("all"),
});

export const Route = createFileRoute("/_authenticated/invoices/")({
  validateSearch: zodValidator(invoicesSearchSchema),
  component: InvoicesList,
});


const statusColor: Record<InvoiceStatus, string> = {
  Draft: "bg-slate-200 text-slate-800",
  Sent: "bg-blue-100 text-blue-800",
  Partial: "bg-amber-100 text-amber-800",
  Paid: "bg-emerald-100 text-emerald-800",
  Overdue: "bg-rose-100 text-rose-800",
  Cancelled: "bg-zinc-200 text-zinc-700",
};

// Escape user-supplied text before injecting into a PostgREST `or(...)` filter.
// Reserved chars (`,`, `(`, `)`) would otherwise break the filter grammar.
function escOr(s: string) {
  return s.replace(/[,()]/g, " ");
}

function useDebounced<T>(value: T, delay = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

function InvoicesList() {
  const qc = useQueryClient();
  const search = Route.useSearch();
  const [q, setQ] = useState("");
  const [company, setCompany] = useState("all");
  const [client, setClient] = useState("all");
  const [status, setStatus] = useState<string>(search.status || "all");
  const [location, setLocation] = useState("");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const qDeb = useDebounced(q.trim());
  const locDeb = useDebounced(location.trim());

  // Sync status filter when URL search param changes (e.g. dashboard deep-link).
  useEffect(() => { setStatus(search.status || "all"); }, [search.status]);

  // Reset to page 1 whenever any filter changes.
  useEffect(() => { setPage(1); }, [qDeb, locDeb, company, client, status, pageSize]);

  const { data: companies = [] } = useQuery({
    queryKey: ["companies"],
    queryFn: async () => (await supabase.from("companies").select("*").order("company_name")).data as Company[],
  });
  const { data: clients = [] } = useQuery({
    queryKey: ["clients"],
    queryFn: async () => (await supabase.from("clients").select("*").is("deleted_at", null)).data as Client[],
  });

  const { data: paged = { rows: [] as Invoice[], total: 0 }, isLoading } = useQuery({
    queryKey: ["invoices", { qDeb, locDeb, company, client, status, page, pageSize }],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const today = new Date().toISOString().slice(0, 10);
      let query = supabase
        .from("invoices")
        .select("*", { count: "exact" })
        .order("invoice_date", { ascending: false });

      if (company !== "all") query = query.eq("company_id", company);
      if (client !== "all") query = query.eq("client_id", client);

      if (status !== "all") {
        if (status === "Overdue") {
          query = query.in("status", ["Sent", "Partial"]).lt("due_date", today).gt("balance_due", 0);
        } else if (status === "Sent" || status === "Partial") {
          // The named status excludes rows that would render as "Overdue".
          query = query.eq("status", status).or(`due_date.gte.${today},balance_due.lte.0`);
        } else {
          query = query.eq("status", status);
        }
      }

      if (locDeb) query = query.ilike("project_location", `%${locDeb}%`);
      if (qDeb) {
        const s = escOr(qDeb);
        query = query.or(`invoice_number.ilike.%${s}%,subject.ilike.%${s}%,project_location.ilike.%${s}%`);
      }

      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      const { data, error, count } = await query.range(from, to);
      if (error) throw error;
      return { rows: (data ?? []) as Invoice[], total: count ?? 0 };
    },
  });

  const pages = Math.max(1, Math.ceil(paged.total / pageSize));

  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("invoices").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { toast.success("Deleted"); qc.invalidateQueries({ queryKey: ["invoices"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const dup = useMutation({
    mutationFn: async (inv: Invoice) => {
      const { data: items } = await supabase.from("invoice_items").select("*").eq("invoice_id", inv.id).order("sort_order");
      const { id: _id, created_at: _c, updated_at: _u, invoice_number: _n, paid_amount: _p, balance_due: _b, status: _s, ...rest } = inv;
      // invoice_number omitted — assign_invoice_number trigger fills it in.
      const { data: newInv, error } = await supabase.from("invoices").insert({
        ...rest, status: "Draft", paid_amount: 0, balance_due: inv.total,
      }).select().single();
      if (error) throw error;
      if (items?.length) {
        await supabase.from("invoice_items").insert(items.map(({ id: _iid, invoice_id: _ii, ...r }) => ({ ...r, invoice_id: (newInv as Invoice).id })));
      }
      return newInv as Invoice;
    },
    onSuccess: () => { toast.success("Duplicated"); qc.invalidateQueries({ queryKey: ["invoices"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Invoices</h1>
          <p className="text-sm text-muted-foreground">Track billing across all companies.</p>
        </div>
        <Button asChild><Link to="/invoices/new"><Plus className="h-4 w-4 mr-1" /> New invoice</Link></Button>
      </div>
      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="grid gap-2 sm:flex sm:flex-wrap">
            <div className="relative sm:min-w-[220px] sm:flex-1">
              <Search className="h-4 w-4 absolute left-2.5 top-3.5 text-muted-foreground" />
              <Input placeholder="Invoice #, subject or location" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8 h-11 text-base" />
            </div>
            <Select value={company} onValueChange={setCompany}>
              <SelectTrigger className="w-full sm:w-[180px] h-11"><SelectValue placeholder="Company" /></SelectTrigger>
              <SelectContent><SelectItem value="all">All companies</SelectItem>{companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.company_name}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={client} onValueChange={setClient}>
              <SelectTrigger className="w-full sm:w-[180px] h-11"><SelectValue placeholder="Client" /></SelectTrigger>
              <SelectContent><SelectItem value="all">All clients</SelectItem>{clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.client_name}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-full sm:w-[160px] h-11"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {(["Draft", "Sent", "Partial", "Paid", "Overdue", "Cancelled"] as InvoiceStatus[]).map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
            <Input
              placeholder="Filter by project location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full sm:w-[220px] h-11 text-base"
            />
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice #</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Due</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && <TableRow><TableCell colSpan={8}>Loading…</TableCell></TableRow>}
                {!isLoading && paged.total === 0 && <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">No invoices.</TableCell></TableRow>}
                {paged.rows.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell className="font-mono">{i.invoice_number}</TableCell>
                    <TableCell>{formatDate(i.invoice_date)}</TableCell>
                    <TableCell>{formatDate(i.due_date)}</TableCell>
                    <TableCell>{clients.find((c) => c.id === i.client_id)?.client_name ?? "-"}</TableCell>
                    <TableCell>{(() => { const s = deriveInvoiceStatus(i); return <Badge className={statusColor[s]} variant="secondary">{s}</Badge>; })()}</TableCell>
                    <TableCell className="text-right">{formatMoney(i.total)}</TableCell>
                    <TableCell className="text-right font-semibold">{formatMoney(i.balance_due)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button asChild variant="ghost" size="icon"><Link to="/invoices/$id" params={{ id: i.id }}><Eye className="h-4 w-4" /></Link></Button>
                        <Button asChild variant="ghost" size="icon"><Link to="/invoices/$id/edit" params={{ id: i.id }}><Pencil className="h-4 w-4" /></Link></Button>
                        <Button variant="ghost" size="icon" onClick={() => dup.mutate(i)}><Copy className="h-4 w-4" /></Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild><Button variant="ghost" size="icon"><Trash2 className="h-4 w-4 text-rose-600" /></Button></AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete invoice?</AlertDialogTitle>
                              <AlertDialogDescription>This deletes the invoice and its items and payments. Cannot be undone.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => del.mutate(i.id)}>Delete</AlertDialogAction>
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
