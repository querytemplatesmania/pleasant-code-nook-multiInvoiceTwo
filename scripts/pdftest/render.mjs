// Render every template with a very long Subject + Contact Person and dump PDFs.
import React from "react";
import { pdf } from "@react-pdf/renderer";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Import templates.tsx directly. It only references types from @/lib/db and
// text helpers from @/lib/defaults (unused in Header/BillToSubject); the actual
// implementation uses no runtime import that would break in Node.
const templatesPath = path.resolve(__dirname, "../../src/features/pdf/templates.tsx");

const { TEMPLATES, TemplatedPdf, resolveTemplate } = await import(templatesPath);

const LONG_SUBJECT =
  "Comprehensive multi-phase enterprise website redesign, migration to Next.js 15, custom CMS integration, SEO audit and 12-month retainer";
const LONG_CONTACT =
  "Dr. Alexandrina Konstantinopolous-Wexler-Baumgartner, Vice President of Global Procurement & Vendor Relations";

const company = {
  id: "c1", user_id: "u1",
  company_name: "Acme Holdings International Pte Ltd",
  uen: "202100000A", email: "billing@acme.example",
  phone: "+65 6123 4567",
  address: "1 Marina Boulevard, #20-01, Singapore 018989",
  postal_code: "018989",
  invoice_prefix: "INV-", quote_prefix: "QT-",
  currency_code: "SGD", currency_symbol: "$", symbol_position: "before",
  bank_details: "DBS 123-456-789", terms_conditions: "Net 30",
  delivery_details: "Standard courier",
  logo_url: null, signature_url: null, seal_url: null,
  pdf_template: "classic",
  created_at: "", updated_at: "",
};
const client = {
  id: "cl1", company_id: "c1",
  client_name: "Zenith Manufacturing Corporation",
  contact_person: null,
  email: "ap@zenith.example", phone: "+65 6222 3333",
  address: "88 Jurong East Street 21, #05-12, Singapore 609601",
  postal_code: "609601", notes: null, deleted_at: null,
  created_at: "", updated_at: "",
};

const items = Array.from({ length: 40 }, (_, i) => ({
  id: `i${i}`,
  item_name: `Line item ${i + 1} — long descriptive title`,
  description: null,
  quantity: 1 + i,
  unit: "hr",
  unit_price: 120 + i * 10,
  discount: 0,
  amount: (1 + i) * (120 + i * 10),
  // Every 5th item has a tall multi-line note to stress row grouping.
  notes: i % 5 === 0
    ? "Note: this line item includes extended detail — subcontractor labor rates, on-site provisioning, after-hours support windows, and a full breakdown of the deliverables that shipped this cycle."
    : null,
  show_notes: i % 5 === 0,
}));
const subtotal = items.reduce((s, it) => s + it.amount, 0);

const outDir = path.resolve(__dirname, "out");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const id of Object.keys(TEMPLATES)) {
  const variant = resolveTemplate(id);
  const doc = {
    kind: "invoice",
    number: "INV-2026-0001",
    date: "2026-07-17",
    dueLabel: "Due",
    dueDate: "2026-08-16",
    subject: LONG_SUBJECT,
    contact_person: LONG_CONTACT,
    subtotal, discount: 250, total: subtotal - 250,
    paid_amount: 500, balance_due: subtotal - 250 - 500,
    notes: "Bank: DBS 123-456-789",
    terms: "Payment due within 30 days.",
    delivery: "Courier within 3 business days.",
    show_bank: true, show_terms: true, show_delivery: true,
    show_signature: true, show_seal: true,
  };
  const el = React.createElement(TemplatedPdf, {
    variant, company, client, doc, items, sym: "$", pos: "before",
  });
  const blob = await pdf(el).toBlob();
  const buf = Buffer.from(await blob.arrayBuffer());
  fs.writeFileSync(path.join(outDir, `${id}.pdf`), buf);
  console.log("wrote", id);
}
