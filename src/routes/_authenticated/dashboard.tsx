import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney, formatDate } from "@/lib/format";
import { Building2, Users, FileText, FileEdit, CreditCard, AlertCircle, CheckCircle2, Timer } from "lucide-react";
import {
  BarChart, Bar, PieChart, Pie, Cell, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

const COLORS = ["#6366f1", "#22c55e", "#f59e0b", "#ef4444", "#94a3b8", "#0ea5e9"];

function Dashboard() {
  const { data: stats } = useQuery({
    queryKey: ["dashboard"],
    queryFn: async () => {
      const [companies, clients, invoices, quotes, payments] = await Promise.all([
        supabase.from("companies").select("id", { count: "exact", head: true }),
        supabase.from("clients").select("id", { count: "exact", head: true }).is("deleted_at", null),
        supabase.from("invoices").select("*"),
        supabase.from("quotes").select("id", { count: "exact", head: true }),
        supabase.from("payments").select("*").order("payment_date", { ascending: false }).limit(5),
      ]);
      const invs = (invoices.data ?? []) as { status: string; total: number; balance_due: number; paid_amount: number; invoice_number: string; id: string; invoice_date: string; due_date: string | null }[];
      const outstanding = invs.reduce((s, i) => s + Number(i.balance_due || 0), 0);
      const paid = invs.reduce((s, i) => s + Number(i.paid_amount || 0), 0);
      const partial = invs.filter((i) => i.status === "Partial").length;
      const now = new Date();
      const monthly = invs
        .filter((i) => new Date(i.invoice_date).getMonth() === now.getMonth() && new Date(i.invoice_date).getFullYear() === now.getFullYear())
        .reduce((s, i) => s + Number(i.total || 0), 0);

      const statusData = ["Draft", "Sent", "Partial", "Paid", "Overdue", "Cancelled"].map((k) => ({
        name: k,
        value: invs.filter((i) => i.status === k).length,
      })).filter((d) => d.value > 0);

      const monthlyIncome: { month: string; revenue: number }[] = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const label = d.toLocaleString(undefined, { month: "short" });
        const revenue = invs
          .filter((iv) => {
            const dt = new Date(iv.invoice_date);
            return dt.getMonth() === d.getMonth() && dt.getFullYear() === d.getFullYear();
          })
          .reduce((s, iv) => s + Number(iv.total || 0), 0);
        monthlyIncome.push({ month: label, revenue });
      }

      const upcoming = invs
        .filter((i) => i.due_date && Number(i.balance_due) > 0 && new Date(i.due_date) >= now)
        .sort((a, b) => new Date(a.due_date!).getTime() - new Date(b.due_date!).getTime())
        .slice(0, 5);
      const latest = [...invs].sort((a, b) => new Date(b.invoice_date).getTime() - new Date(a.invoice_date).getTime()).slice(0, 5);

      return {
        companies: companies.count ?? 0,
        clients: clients.count ?? 0,
        invoices: invs.length,
        quotes: quotes.count ?? 0,
        outstanding, paid, partial, monthly,
        statusData, monthlyIncome, upcoming, latest,
        payments: payments.data ?? [],
      };
    },
  });

  const cards = [
    { label: "Companies", value: stats?.companies ?? 0, icon: Building2, color: "text-indigo-600", to: "/companies" },
    { label: "Clients", value: stats?.clients ?? 0, icon: Users, color: "text-emerald-600", to: "/clients" },
    { label: "Invoices", value: stats?.invoices ?? 0, icon: FileText, color: "text-blue-600", to: "/invoices" },
    { label: "Quotes", value: stats?.quotes ?? 0, icon: FileEdit, color: "text-purple-600", to: "/quotes" },
    { label: "Outstanding", value: formatMoney(stats?.outstanding ?? 0), icon: AlertCircle, color: "text-rose-600", to: "/invoices", search: { status: "Sent" } },
    { label: "Paid", value: formatMoney(stats?.paid ?? 0), icon: CheckCircle2, color: "text-emerald-600", to: "/invoices", search: { status: "Paid" } },
    { label: "Partial", value: stats?.partial ?? 0, icon: Timer, color: "text-amber-600", to: "/invoices", search: { status: "Partial" } },
    { label: "This Month", value: formatMoney(stats?.monthly ?? 0), icon: CreditCard, color: "text-cyan-600", to: "/payments" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground text-sm">Overview across all your companies.</p>
      </div>
      <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
        {cards.map((c) => (
          <Link
            key={c.label}
            to={c.to}
            search={c.search as never}
            className="block transition hover:shadow-md hover:-translate-y-0.5 rounded-lg"
          >
            <Card className="h-full">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs text-muted-foreground">{c.label}</div>
                    <div className="text-2xl font-semibold mt-1">{c.value}</div>
                  </div>
                  <c.icon className={`h-6 w-6 ${c.color}`} />
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Invoice status</CardTitle></CardHeader>
          <CardContent className="h-72">
            {stats?.statusData?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={stats.statusData} dataKey="value" nameKey="name" outerRadius={90} label>
                    {stats.statusData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Legend />
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : <div className="text-sm text-muted-foreground">No data yet.</div>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Monthly revenue</CardTitle></CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={stats?.monthlyIncome ?? []}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip />
                <Line type="monotone" dataKey="revenue" stroke="#6366f1" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Latest invoices</CardTitle></CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {(stats?.latest ?? []).map((i) => (
                <li key={i.id} className="flex justify-between border-b pb-2 last:border-none">
                  <span className="font-mono">{i.invoice_number}</span>
                  <span>{formatDate(i.invoice_date)}</span>
                  <span className="font-semibold">{formatMoney(i.total)}</span>
                </li>
              ))}
              {!stats?.latest?.length && <div className="text-muted-foreground">No invoices yet.</div>}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Upcoming due</CardTitle></CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {(stats?.upcoming ?? []).map((i) => (
                <li key={i.id} className="flex justify-between border-b pb-2 last:border-none">
                  <span className="font-mono">{i.invoice_number}</span>
                  <span>{formatDate(i.due_date)}</span>
                  <span className="font-semibold text-rose-600">{formatMoney(i.balance_due)}</span>
                </li>
              ))}
              {!stats?.upcoming?.length && <div className="text-muted-foreground">Nothing coming up.</div>}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
