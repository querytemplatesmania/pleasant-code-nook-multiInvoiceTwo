// Render quote PDFs with and without additional_note; convert to images for QA.
import React from "react";
import { pdf } from "@react-pdf/renderer";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { TEMPLATES, TemplatedPdf, resolveTemplate } = await import(
  path.resolve(__dirname, "../../src/features/pdf/templates.tsx")
);

const company = {
  id: "c1", user_id: "u1",
  company_name: "Acme Holdings Pte Ltd",
  uen: "202100000A", email: "billing@acme.example",
  phone: "+65 6123 4567",
  address: "1 Marina Boulevard, Singapore 018989",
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
  contact_person: "Jane Doe",
  email: "ap@zenith.example", phone: "+65 6222 3333",
  address: "88 Jurong East Street 21, Singapore 609601",
  postal_code: "609601", notes: null, deleted_at: null,
  created_at: "", updated_at: "",
};

const LONG_WORD = "Supercalifragilisticexpialidocious".repeat(3) + "Antidisestablishmentarianism".repeat(3);
const MULTI_PARA = [
  "Paragraph one: please confirm the delivery slot before dispatch.",
  "",
  "Paragraph two: subject to weather, some items may be shipped separately.",
  "",
  "Paragraph three: contact ops@example.com for schedule changes.",
].join("\n");

const scenarios = [
  { name: "no-note", items: 6, note: null },
  { name: "short-note", items: 6, note: "Please review before signing." },
  { name: "long-note", items: 6, note: ("Line of context. ".repeat(30)).trim() },
  { name: "multi-paragraph", items: 6, note: MULTI_PARA },
  { name: "long-word", items: 6, note: `Reference token: ${LONG_WORD}` },
  { name: "many-items-with-note", items: 30, note: "Delivery timeline may shift. Confirm before dispatch." },
  { name: "many-items-long-note", items: 30, note: MULTI_PARA + "\n\n" + ("More context. ".repeat(20)) },
];

const templateIds = [
  "classic", "modern-slim", "bold-header", "sidebar-left", "sidebar-right",
  "minimal-mono", "boxed", "serif-formal", "compact-dense", "banner-top",
];

const outDir = path.resolve(__dirname, "note-out");
const kinds = ["quote", "invoice"];
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const tid of templateIds) {
  const variant = resolveTemplate(tid);
  for (const kind of kinds) {
    for (const s of scenarios) {
      const items = Array.from({ length: s.items }, (_, i) => ({
        id: `i${i}`,
        item_name: `Line item ${i + 1}`,
        description: null,
        quantity: 1 + i, unit: "hr",
        unit_price: 120 + i * 10, discount: 0,
        amount: (1 + i) * (120 + i * 10),
        notes: null, show_notes: false,
      }));
      const subtotal = items.reduce((a, it) => a + it.amount, 0);
      const isInv = kind === "invoice";
      const doc = {
        kind,
        number: isInv ? "INV-2026-0001" : "QT-2026-0001",
        date: "2026-07-17",
        dueLabel: isInv ? "Due" : "Expiry",
        dueDate: "2026-08-16",
        subject: "Website redesign proposal",
        contact_person: "Jane Doe",
        subtotal, discount: 100, total: subtotal - 100,
        paid_amount: isInv ? 500 : undefined,
        balance_due: isInv ? subtotal - 100 - 500 : undefined,
        notes: "Bank: DBS 123-456-789",
        terms: "Payment due within 30 days.",
        delivery: "Courier within 3 business days.",
        additional_note: s.note,
        show_bank: true, show_terms: true, show_delivery: true,
        show_signature: true, show_seal: true,
      };
      const el = React.createElement(TemplatedPdf, {
        variant, company, client, doc, items, sym: "$", pos: "before",
      });
      const blob = await pdf(el).toBlob();
      const buf = Buffer.from(await blob.arrayBuffer());
      const fname = `${kind}__${tid}__${s.name}.pdf`;
      fs.writeFileSync(path.join(outDir, fname), buf);
      console.log("wrote", fname);
    }
  }
}

