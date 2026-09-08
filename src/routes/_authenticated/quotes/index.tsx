import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Client, Company, Quote, QuoteStatus } from "@/lib/db";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Plus, Search, Eye, Pencil, Copy, Trash2, ArrowRightLeft } from "lucide-react";
import { toast } from "sonner";
import { DataPagination, DEFAULT_PAGE_SIZE } from "@/components/data-pagination";
import { formatDate, formatMoney } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/quotes/")({
  component: QuotesList,
});

const statusColor: Record<QuoteStatus, string> = {
  Draft: "bg-slate-200 text-slate-800",
  Sent: "bg-sky-100 text-sky-800",
  Accepted: "bg-emerald-100 text-emerald-800",
  Rejected: "bg-rose-100 text-rose-800",
  Expired: "bg-amber-100 text-amber-800",
};

function escOr(s: string) { return s.replace(/[,()]/g, " "); }

function useDebounced<T>(value: T, delay = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

function QuotesList() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [company, setCompany] = useState("all");
  const [status, setStatus] = useState<string>("all");
  const [location, setLocation] = useState("");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const qDeb = useDebounced(q.trim());
  const locDeb = useDebounced(location.trim());
  useEffect(() => { setPage(1); }, [qDeb, locDeb, company, status, pageSize]);

  const { data: companies = [] } = useQuery({ queryKey: ["companies"], queryFn: async () => (await supabase.from("companies").select("*")).data as Company[] });
  const { data: clients = [] } = useQuery({ queryKey: ["clients"], queryFn: async () => (await supabase.from("clients").select("*").is("deleted_at", null)).data as Client[] });

  const { data: paged = { rows: [] as Quote[], total: 0 }, isLoading } = useQuery({
    queryKey: ["quotes", { qDeb, locDeb, company, status, page, pageSize }],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = supabase.from("quotes").select("*", { count: "exact" }).order("quote_date", { ascending: false });
      if (company !== "all") query = query.eq("company_id", company);
      if (status !== "all") query = query.eq("status", status);
      if (locDeb) query = query.ilike("project_location", `%${locDeb}%`);
      if (qDeb) {
        const s = escOr(qDeb);
        query = query.or(`quote_number.ilike.%${s}%,subject.ilike.%${s}%,project_location.ilike.%${s}%`);
      }
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      const { data, error, count } = await query.range(from, to);
      if (error) throw error;
      return { rows: (data ?? []) as Quote[], total: count ?? 0 };
    },
  });

  const pages = Math.max(1, Math.ceil(paged.total / pageSize));

  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("quotes").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { toast.success("Deleted"); qc.invalidateQueries({ queryKey: ["quotes"] }); },
  });

  const dup = useMutation({
    mutationFn: async (qt: Quote) => {
      const { data: items } = await supabase.from("quote_items").select("*").eq("quote_id", qt.id).order("sort_order");
      const { id: _id, created_at: _c, updated_at: _u, quote_number: _n, status: _s, ...rest } = qt;
      // quote_number omitted — assign_quote_number trigger fills it in.
      const { data: newQ, error } = await supabase.from("quotes").insert({ ...rest, status: "Draft" }).select().single();
      if (error) throw error;
      if (items?.length) await supabase.from("quote_items").insert(items.map(({ id: _iid, quote_id: _qi, ...r }) => ({ ...r, quote_id: (newQ as Quote).id })));
      return newQ as Quote;
    },
    onSuccess: () => { toast.success("Duplicated"); qc.invalidateQueries({ queryKey: ["quotes"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const convert = useMutation({
    mutationFn: async (qt: Quote) => {
      const { data, error } = await supabase.rpc("convert_quote_to_invoice", { _quote_id: qt.id });
      if (error) throw error;
      return { id: data as string };
    },
    onSuccess: (inv) => { toast.success("Converted to invoice"); qc.invalidateQueries({ queryKey: ["invoices"] }); qc.invalidateQueries({ queryKey: ["quotes"] }); window.location.assign(`/invoices/${inv.id}`); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div><h1 className="text-2xl font-bold">Quotes</h1><p className="text-sm text-muted-foreground">Proposals & quotations.</p></div>
        <Button asChild><Link to="/quotes/new"><Plus className="h-4 w-4 mr-1" /> New quote</Link></Button>
      </div>
      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="grid gap-2 sm:flex sm:flex-wrap">
            <div className="relative sm:min-w-[220px] sm:flex-1">
              <Search className="h-4 w-4 absolute left-2.5 top-3.5 text-muted-foreground" />
              <Input placeholder="Quote #, subject or location" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8 h-11 text-base" />
            </div>
            <Select value={company} onValueChange={setCompany}>
              <SelectTrigger className="w-full sm:w-[180px] h-11"><SelectValue placeholder="Company" /></SelectTrigger>
              <SelectContent><SelectItem value="all">All companies</SelectItem>{companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.company_name}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-full sm:w-[160px] h-11"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {(["Draft", "Sent", "Accepted", "Rejected", "Expired"] as QuoteStatus[]).map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
            <Input placeholder="Filter by project location" value={location} onChange={(e) => setLocation(e.target.value)} className="w-full sm:w-[220px] h-11 text-base" />
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Quote #</TableHead><TableHead>Date</TableHead><TableHead>Expires</TableHead><TableHead>Client</TableHead>
                <TableHead>Status</TableHead><TableHead className="text-right">Total</TableHead><TableHead className="text-right">Actions</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {isLoading && <TableRow><TableCell colSpan={7}>Loading…</TableCell></TableRow>}
                {paged.rows.map((qt) => (
                  <TableRow key={qt.id}>
                    <TableCell className="font-mono">{qt.quote_number}</TableCell>
                    <TableCell>{formatDate(qt.quote_date)}</TableCell>
                    <TableCell>{formatDate(qt.expiry_date)}</TableCell>
                    <TableCell>{clients.find((c) => c.id === qt.client_id)?.client_name ?? "-"}</TableCell>
                    <TableCell><Badge className={statusColor[qt.status]} variant="secondary">{qt.status}</Badge></TableCell>
                    <TableCell className="text-right">{formatMoney(qt.total)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button asChild variant="ghost" size="icon"><Link to="/quotes/$id" params={{ id: qt.id }}><Eye className="h-4 w-4" /></Link></Button>
                        <Button asChild variant="ghost" size="icon"><Link to="/quotes/$id/edit" params={{ id: qt.id }}><Pencil className="h-4 w-4" /></Link></Button>
                        <Button variant="ghost" size="icon" onClick={() => dup.mutate(qt)}><Copy className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" title="Convert to invoice" onClick={() => convert.mutate(qt)}><ArrowRightLeft className="h-4 w-4" /></Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild><Button variant="ghost" size="icon"><Trash2 className="h-4 w-4 text-rose-600" /></Button></AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader><AlertDialogTitle>Delete quote?</AlertDialogTitle><AlertDialogDescription>This cannot be undone.</AlertDialogDescription></AlertDialogHeader>
                            <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => del.mutate(qt.id)}>Delete</AlertDialogAction></AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {!isLoading && paged.total === 0 && <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">No quotes.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </div>
          <DataPagination page={Math.min(page, pages)} pages={pages} total={paged.total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        </CardContent>
      </Card>
    </div>
  );
}
