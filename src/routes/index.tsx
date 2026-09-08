import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import {
  ArrowUpRight,
  Building2,
  FileText,
  CreditCard,
  BarChart3,
  Sparkles,
  ShieldCheck,
  Globe2,
  Layers,
} from "lucide-react";

export const Route = createFileRoute("/")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ to: "/dashboard" });
  },
  component: Landing,
});

// Emerald Prestige palette
const C = {
  ink: "#04231b",       // deepest emerald / near-black
  emerald: "#064e3b",
  green: "#0d7a5f",
  gold: "#c9a84c",
  goldSoft: "#e6cf88",
  cream: "#f5f0e0",
  paper: "#faf6ea",
};

const display = { fontFamily: "'Space Grotesk', ui-sans-serif, system-ui" };
const body = { fontFamily: "'DM Sans', ui-sans-serif, system-ui" };

function Landing() {
  return (
    <div
      style={{ background: C.paper, color: C.ink, ...body }}
      className="min-h-screen w-full overflow-x-hidden"
    >
      {/* NAV */}
      <header className="mx-auto max-w-7xl px-6 pt-6">
        <nav className="flex items-center justify-between rounded-full border px-5 py-3"
             style={{ borderColor: `${C.emerald}22`, background: `${C.cream}cc`, backdropFilter: "blur(8px)" }}>
          <Link to="/" className="flex items-center gap-2">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-md text-sm font-bold"
              style={{ background: C.emerald, color: C.gold, ...display }}
            >
              M
            </span>
            <span className="font-semibold tracking-tight" style={display}>MultiInvoice</span>
          </Link>
          <div className="hidden md:flex items-center gap-8 text-sm" style={{ color: `${C.ink}b0` }}>
            <a href="#features" className="hover:opacity-70">Features</a>
            <a href="#workflow" className="hover:opacity-70">Workflow</a>
            <a href="#trust" className="hover:opacity-70">Why us</a>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/auth" className="hidden sm:inline text-sm font-medium hover:opacity-70">Sign in</Link>
            <Link
              to="/auth"
              search={{ mode: "signup" }}
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition-transform hover:-translate-y-0.5"
              style={{ background: C.ink, color: C.gold }}
            >
              Start free <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </nav>
      </header>

      {/* HERO */}
      <section className="mx-auto max-w-7xl px-6 pt-16 md:pt-24 pb-10">
        <div className="grid gap-10 md:grid-cols-12 items-end">
          <div className="md:col-span-8">
            <div
              className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs uppercase tracking-widest"
              style={{ borderColor: `${C.gold}80`, color: C.emerald }}
            >
              <Sparkles className="h-3 w-3" style={{ color: C.gold }} />
              Multi-company invoicing suite
            </div>
            <h1
              className="mt-6 text-5xl md:text-7xl lg:text-8xl font-medium leading-[0.95] tracking-tight"
              style={display}
            >
              Every company.<br />
              Every invoice.<br />
              <span style={{ color: C.green, fontStyle: "italic", fontWeight: 400 }}>
                One quiet place.
              </span>
            </h1>
          </div>
          <div className="md:col-span-4 md:pl-8 md:border-l" style={{ borderColor: `${C.emerald}20` }}>
            <p className="text-base md:text-lg" style={{ color: `${C.ink}c0` }}>
              MultiInvoice unifies unlimited companies, clients, quotations, invoices and
              payments — with beautifully typeset PDFs and live reporting.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-medium"
                style={{ background: C.emerald, color: C.gold }}
              >
                Get started <ArrowUpRight className="h-4 w-4" />
              </Link>
              <Link
                to="/auth"
                className="inline-flex items-center rounded-full border px-5 py-2.5 text-sm font-medium"
                style={{ borderColor: C.ink, color: C.ink }}
              >
                Sign in
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* BENTO GRID */}
      <section id="features" className="mx-auto max-w-7xl px-6 pb-16">
        <div className="grid gap-4 md:grid-cols-6 md:auto-rows-[minmax(160px,auto)]">
          {/* Big feature */}
          <BentoCard className="md:col-span-4 md:row-span-2" bg={C.emerald} fg={C.cream} accent={C.gold}>
            <div className="flex flex-col h-full justify-between gap-8">
              <Building2 className="h-8 w-8" style={{ color: C.gold }} />
              <div>
                <h3 className="text-3xl md:text-4xl font-medium leading-tight" style={display}>
                  Unlimited companies, each with its own soul.
                </h3>
                <p className="mt-3 text-sm md:text-base opacity-80 max-w-md">
                  Distinct branding, numbering sequences, tax profiles and
                  signatures — switch context in a keystroke.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-4 border-t" style={{ borderColor: `${C.gold}40` }}>
                {["Acme Ltd", "Northwind", "Kiln & Co."].map((n, i) => (
                  <div key={n} className="rounded-lg px-3 py-2 text-xs" style={{ background: `${C.cream}12` }}>
                    <div className="opacity-60">Company {i + 1}</div>
                    <div className="font-medium" style={display}>{n}</div>
                  </div>
                ))}
              </div>
            </div>
          </BentoCard>

          <BentoCard className="md:col-span-2" bg={C.gold} fg={C.ink}>
            <FileText className="h-6 w-6" />
            <h3 className="mt-4 text-xl font-medium" style={display}>Invoices & Quotes</h3>
            <p className="mt-1 text-sm opacity-80">
              Line-item notes, discounts, currencies and stunning PDF export.
            </p>
          </BentoCard>

          <BentoCard className="md:col-span-2" bg={C.cream} fg={C.ink}>
            <CreditCard className="h-6 w-6" style={{ color: C.green }} />
            <h3 className="mt-4 text-xl font-medium" style={display}>Partial payments</h3>
            <p className="mt-1 text-sm opacity-70">
              Log any payment, on any invoice — balances update instantly.
            </p>
          </BentoCard>

          {/* Reports large */}
          <BentoCard className="md:col-span-3" bg={C.ink} fg={C.cream} accent={C.gold}>
            <div className="flex items-start justify-between">
              <BarChart3 className="h-6 w-6" style={{ color: C.gold }} />
              <span className="text-xs uppercase tracking-widest" style={{ color: C.goldSoft }}>Live</span>
            </div>
            <h3 className="mt-4 text-2xl font-medium" style={display}>Reports that tell the truth</h3>
            <div className="mt-5 grid grid-cols-3 gap-3">
              {[
                { k: "Revenue", v: "$284k" },
                { k: "Outstanding", v: "$42k" },
                { k: "Paid MoM", v: "+18%" },
              ].map((s) => (
                <div key={s.k} className="rounded-lg p-3" style={{ background: `${C.cream}0d` }}>
                  <div className="text-[10px] uppercase tracking-widest opacity-60">{s.k}</div>
                  <div className="mt-1 text-lg font-medium" style={{ ...display, color: C.gold }}>{s.v}</div>
                </div>
              ))}
            </div>
          </BentoCard>

          <BentoCard className="md:col-span-3" bg={C.green} fg={C.cream}>
            <Layers className="h-6 w-6" style={{ color: C.goldSoft }} />
            <h3 className="mt-4 text-2xl font-medium" style={display}>10 tailored PDF templates</h3>
            <p className="mt-2 text-sm opacity-85">
              Classic, minimal mono, bold header, sidebar, compact dense —
              every template proofed for print and email.
            </p>
            <div className="mt-4 flex gap-1.5">
              {Array.from({ length: 10 }).map((_, i) => (
                <div
                  key={i}
                  className="h-10 w-7 rounded-sm"
                  style={{
                    background: `${C.cream}${(20 + i * 6).toString(16)}`,
                    border: `1px solid ${C.goldSoft}40`,
                  }}
                />
              ))}
            </div>
          </BentoCard>

          <BentoCard className="md:col-span-2" bg={C.paper} fg={C.ink} border={C.emerald}>
            <ShieldCheck className="h-6 w-6" style={{ color: C.emerald }} />
            <h3 className="mt-4 text-lg font-medium" style={display}>Bank-level RLS</h3>
            <p className="mt-1 text-sm opacity-70">Row-level security keeps every company's data siloed.</p>
          </BentoCard>

          <BentoCard className="md:col-span-2" bg={C.paper} fg={C.ink} border={C.emerald}>
            <Globe2 className="h-6 w-6" style={{ color: C.emerald }} />
            <h3 className="mt-4 text-lg font-medium" style={display}>Multi-currency</h3>
            <p className="mt-1 text-sm opacity-70">Bill globally with locale-aware numbering & symbols.</p>
          </BentoCard>

          <BentoCard className="md:col-span-2" bg={C.paper} fg={C.ink} border={C.emerald}>
            <Sparkles className="h-6 w-6" style={{ color: C.gold }} />
            <h3 className="mt-4 text-lg font-medium" style={display}>Auto numbering</h3>
            <p className="mt-1 text-sm opacity-70">Per-company sequences, prefixes, and yearly resets.</p>
          </BentoCard>
        </div>
      </section>

      {/* WORKFLOW */}
      <section id="workflow" className="mx-auto max-w-7xl px-6 py-20">
        <div className="grid md:grid-cols-12 gap-10">
          <div className="md:col-span-4">
            <h2 className="text-4xl md:text-5xl font-medium tracking-tight" style={display}>
              A workflow<br />that <em style={{ color: C.green, fontWeight: 400 }}>respects</em><br />your time.
            </h2>
          </div>
          <div className="md:col-span-8 grid sm:grid-cols-3 gap-6">
            {[
              { n: "01", t: "Create a company", d: "Add branding, tax, signature, numbering. Reuse across every document." },
              { n: "02", t: "Draft & send", d: "Build quotes, convert to invoices, export polished PDFs in one click." },
              { n: "03", t: "Get paid, report", d: "Track partial payments, view real-time revenue and outstanding." },
            ].map((s) => (
              <div key={s.n} className="border-t pt-5" style={{ borderColor: `${C.ink}25` }}>
                <div className="text-xs tracking-widest" style={{ color: C.gold, ...display }}>{s.n}</div>
                <h3 className="mt-3 text-lg font-medium" style={display}>{s.t}</h3>
                <p className="mt-2 text-sm" style={{ color: `${C.ink}a0` }}>{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section id="trust" className="mx-auto max-w-7xl px-6 pb-20">
        <div
          className="rounded-3xl p-10 md:p-16 flex flex-col md:flex-row items-start md:items-center justify-between gap-8"
          style={{ background: C.emerald, color: C.cream }}
        >
          <div className="max-w-2xl">
            <h2 className="text-3xl md:text-5xl font-medium tracking-tight" style={display}>
              Ready to invoice with authority?
            </h2>
            <p className="mt-3 opacity-80">
              Start free. No credit card. Bring every one of your companies under one prestigious roof.
            </p>
          </div>
          <Link
            to="/auth"
            search={{ mode: "signup" }}
            className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold whitespace-nowrap"
            style={{ background: C.gold, color: C.ink }}
          >
            Create your account <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t" style={{ borderColor: `${C.ink}15` }}>
        <div className="mx-auto max-w-7xl px-6 py-8 flex flex-col md:flex-row items-center justify-between gap-4 text-sm" style={{ color: `${C.ink}80` }}>
          <div className="flex items-center gap-2">
            <span
              className="flex h-6 w-6 items-center justify-center rounded text-xs font-bold"
              style={{ background: C.emerald, color: C.gold, ...display }}
            >M</span>
            <span style={display}>MultiInvoice</span>
          </div>
          <div>© {new Date().getFullYear()} MultiInvoice. Crafted with care.</div>
        </div>
      </footer>
    </div>
  );
}

function BentoCard({
  children,
  className = "",
  bg,
  fg,
  accent,
  border,
}: {
  children: React.ReactNode;
  className?: string;
  bg: string;
  fg: string;
  accent?: string;
  border?: string;
}) {
  return (
    <div
      className={`rounded-2xl p-6 md:p-7 transition-transform hover:-translate-y-0.5 ${className}`}
      style={{
        background: bg,
        color: fg,
        border: border ? `1px solid ${border}30` : "none",
        boxShadow: accent ? `inset 0 0 0 1px ${accent}20` : undefined,
      }}
    >
      {children}
    </div>
  );
}
