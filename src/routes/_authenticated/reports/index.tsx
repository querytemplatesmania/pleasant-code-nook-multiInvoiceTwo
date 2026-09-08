import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Company, Client, Invoice, Payment } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatMoney } from "@/lib/format";
import { Download } from "lucide-react";
import * as XLSX from "xlsx";

export const Route = createFileRoute("/_authenticated/reports/")({
  component: ReportsPage,
});

type ReportKind = "revenue" | "outstanding" | "invoices" | "payments" | "client" | "company";

function ReportsPage() {
  const [kind, setKind] = useState<ReportKind>("revenue");
  const [from, setFrom] = useState<string>("");
  const [to, setTo] = useState<string>("");

  const { data } = useQuery({
    queryKey: ["report-data"],
    queryFn: async () => {
      const [{ data: c }, { data: cl }, { data: inv }, { data: pay }] = await Promise.all([
        supabase.from("companies").select("*"),
        supabase.from("clients").select("*"),
        supabase.from("invoices").select("*"),
        supabase.from("payments").select("*"),
      ]);
      return { companies: c as Company[], clients: cl as Client[], invoices: inv as Invoice[], payments: pay as Payment[] };
    },
  });

  const rows: Record<string, string | number>[] = useMemo(() => {
    if (!data) return [] as Record<string, string | number>[];
    const invsAll = data.invoices;
    const invs = invsAll.filter((i) => (!from || i.invoice_date >= from) && (!to || i.invoice_date <= to));
    switch (kind) {
      case "revenue":
        return invs.map((i) => ({ Invoice: i.invoice_number, Date: i.invoice_date, Client: data.clients.find((c) => c.id === i.client_id)?.client_name ?? "", Total: Number(i.total) }));
      case "outstanding":
        return invs.filter((i) => Number(i.balance_due) > 0).map((i) => ({ Invoice: i.invoice_number, Due: i.due_date ?? "", Client: data.clients.find((c) => c.id === i.client_id)?.client_name ?? "", Balance: Number(i.balance_due) }));
      case "invoices":
        return invs.map((i) => ({ Invoice: i.invoice_number, Date: i.invoice_date, Status: i.status, Client: data.clients.find((c) => c.id === i.client_id)?.client_name ?? "", Total: Number(i.total), Paid: Number(i.paid_amount), Balance: Number(i.balance_due) }));
      case "payments":
        return data.payments
          .filter((p) => (!from || p.payment_date >= from) && (!to || p.payment_date <= to))
          .map((p) => {
            const inv = invsAll.find((i) => i.id === p.invoice_id);
            return { Date: p.payment_date, Invoice: inv?.invoice_number ?? "", Method: p.payment_method, Reference: p.reference_number ?? "", Amount: Number(p.amount) };
          });
      case "client": {
        const map = new Map<string, { name: string; total: number; paid: number; balance: number }>();
        invs.forEach((i) => {
          const key = i.client_id;
          const name = data.clients.find((c) => c.id === key)?.client_name ?? "?";
          const e = map.get(key) ?? { name, total: 0, paid: 0, balance: 0 };
          e.total += Number(i.total); e.paid += Number(i.paid_amount); e.balance += Number(i.balance_due);
          map.set(key, e);
        });
        return Array.from(map.values()).map((v) => ({ Client: v.name, Total: v.total, Paid: v.paid, Balance: v.balance }));
      }
      case "company": {
        const map = new Map<string, { name: string; total: number; paid: number; balance: number }>();
        invs.forEach((i) => {
          const key = i.company_id;
          const name = data.companies.find((c) => c.id === key)?.company_name ?? "?";
          const e = map.get(key) ?? { name, total: 0, paid: 0, balance: 0 };
          e.total += Number(i.total); e.paid += Number(i.paid_amount); e.balance += Number(i.balance_due);
          map.set(key, e);
        });
        return Array.from(map.values()).map((v) => ({ Company: v.name, Total: v.total, Paid: v.paid, Balance: v.balance }));
      }
    }
  }, [data, kind, from, to]) as Record<string, string | number>[];

  const exportCsv = () => {
    if (!rows.length) return;
    const cols = Object.keys(rows[0]);
    const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => JSON.stringify(r[c] ?? "")).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${kind}-report.csv`; a.click();
  };
  const exportXlsx = () => {
    if (!rows.length) return;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), kind);
    XLSX.writeFile(wb, `${kind}-report.xlsx`);
  };

  const cols = rows[0] ? Object.keys(rows[0]) : [];

  return (
    <div className="space-y-4">
      <div><h1 className="text-2xl font-bold">Reports</h1><p className="text-sm text-muted-foreground">Analyse revenue, outstanding and more.</p></div>
      <Card>
        <CardHeader><CardTitle>Filters</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-3 items-end">
          <div className="space-y-1"><Label>Report</Label>
            <Select value={kind} onValueChange={(v: ReportKind) => setKind(v)}>
              <SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="revenue">Revenue</SelectItem>
                <SelectItem value="outstanding">Outstanding</SelectItem>
                <SelectItem value="invoices">Invoices</SelectItem>
                <SelectItem value="payments">Payments</SelectItem>
                <SelectItem value="client">Client-wise</SelectItem>
                <SelectItem value="company">Company-wise</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1"><Label>From</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div className="space-y-1"><Label>To</Label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          <Button variant="outline" onClick={exportCsv}><Download className="h-4 w-4 mr-1" /> CSV</Button>
          <Button variant="outline" onClick={exportXlsx}><Download className="h-4 w-4 mr-1" /> Excel</Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4 overflow-x-auto">
          <Table>
            <TableHeader><TableRow>{cols.map((c) => <TableHead key={c} className={typeof rows[0]?.[c] === "number" ? "text-right" : ""}>{c}</TableHead>)}</TableRow></TableHeader>
            <TableBody>
              {(rows ?? []).map((r, i) => (
                <TableRow key={i}>
                  {cols.map((c) => (
                    <TableCell key={c} className={typeof r[c] === "number" ? "text-right" : ""}>
                      {typeof r[c] === "number" ? formatMoney(r[c] as number) : (c === "Date" || c === "Due" ? formatDate(r[c] as string) : r[c])}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
              {rows?.length === 0 && <TableRow><TableCell colSpan={cols.length || 1} className="py-8 text-center text-muted-foreground">No data.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
