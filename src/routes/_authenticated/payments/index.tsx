import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Payment, Invoice, Client } from "@/lib/db";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search } from "lucide-react";
import { formatDate, formatMoney } from "@/lib/format";
import { useEffect, useState } from "react";
import { DataPagination, DEFAULT_PAGE_SIZE } from "@/components/data-pagination";

export const Route = createFileRoute("/_authenticated/payments/")({
  component: PaymentsPage,
});

const METHODS = ["Cash", "Bank", "Cheque", "PayNow", "Transfer"] as const;
type PaymentRow = { p: Payment; inv?: Invoice; cli?: Client };

function escOr(s: string) { return s.replace(/[,()]/g, " "); }
function useDebounced<T>(value: T, delay = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), delay); return () => clearTimeout(t); }, [value, delay]);
  return v;
}

function PaymentsPage() {
  const [q, setQ] = useState("");
  const [method, setMethod] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const qDeb = useDebounced(q.trim());
  useEffect(() => { setPage(1); }, [qDeb, method, from, to, pageSize]);

  const { data: paged = { rows: [] as PaymentRow[], total: 0 }, isLoading } = useQuery({
    queryKey: ["payments-page", { qDeb, method, from, to, page, pageSize }],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const hasQ = qDeb.length > 0;
      // Use !inner when search must filter parent rows by embedded invoice columns.
      const embed = hasQ
        ? "*, invoice:invoices!inner(*, client:clients(*))"
        : "*, invoice:invoices(*, client:clients(*))";
      let query = supabase.from("payments").select(embed, { count: "exact" }).order("payment_date", { ascending: false });
      if (method !== "all") query = query.eq("payment_method", method);
      if (from) query = query.gte("payment_date", from);
      if (to) query = query.lte("payment_date", to);
      if (hasQ) {
        const s = escOr(qDeb);
        // Match on payment reference OR the joined invoice number.
        query = query.or(`reference_number.ilike.%${s}%,invoice_number.ilike.%${s}%`, { referencedTable: "invoices" });
      }
      const rangeFrom = (page - 1) * pageSize;
      const { data, error, count } = await query.range(rangeFrom, rangeFrom + pageSize - 1);
      if (error) throw error;
      const rows: PaymentRow[] = (data ?? []).map((row: any) => {
        const { invoice, ...p } = row;
        if (!invoice) return { p: p as Payment };
        const { client, ...inv } = invoice;
        return { p: p as Payment, inv: inv as Invoice, cli: (client ?? undefined) as Client | undefined };
      });
      return { rows, total: count ?? 0 };
    },
  });
  const pages = Math.max(1, Math.ceil(paged.total / pageSize));

  return (
    <div className="space-y-4">
      <div><h1 className="text-2xl font-bold">Payments</h1><p className="text-sm text-muted-foreground">Everything received.</p></div>
      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="grid gap-2 sm:flex sm:flex-wrap">
            <div className="relative sm:min-w-[220px] sm:flex-1">
              <Search className="h-4 w-4 absolute left-2.5 top-3.5 text-muted-foreground" />
              <Input placeholder="Invoice # or reference…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8 h-11 text-base" />
            </div>
            <Select value={method} onValueChange={setMethod}>
              <SelectTrigger className="w-full sm:w-[160px] h-11"><SelectValue placeholder="Method" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All methods</SelectItem>
                {METHODS.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
              </SelectContent>
            </Select>
            <Input type="date" className="w-full sm:w-[160px] h-11 text-base" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="From" />
            <Input type="date" className="w-full sm:w-[160px] h-11 text-base" value={to} onChange={(e) => setTo(e.target.value)} placeholder="To" />
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Invoice</TableHead><TableHead>Client</TableHead><TableHead>Method</TableHead><TableHead>Reference</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader>
              <TableBody>
                {isLoading && <TableRow><TableCell colSpan={6}>Loading…</TableCell></TableRow>}
                {paged.rows.map(({ p, inv, cli }) => (
                  <TableRow key={p.id}>
                    <TableCell>{formatDate(p.payment_date)}</TableCell>
                    <TableCell>{inv ? <Link to="/invoices/$id" params={{ id: inv.id }} className="font-mono underline">{inv.invoice_number}</Link> : "-"}</TableCell>
                    <TableCell>{cli?.client_name ?? "-"}</TableCell>
                    <TableCell>{p.payment_method}</TableCell>
                    <TableCell>{p.reference_number ?? "-"}</TableCell>
                    <TableCell className="text-right font-semibold">{formatMoney(Number(p.amount))}</TableCell>
                  </TableRow>
                ))}
                {!isLoading && paged.total === 0 && <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">No payments{qDeb || method !== "all" || from || to ? " match." : " yet."}</TableCell></TableRow>}
              </TableBody>
            </Table>
          </div>
          <DataPagination page={Math.min(page, pages)} pages={pages} total={paged.total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        </CardContent>
      </Card>
    </div>
  );
}
