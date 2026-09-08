// Render invoice PDFs for every on/off combination of
// show_bank, show_terms, show_delivery — verify FooterDetails column order.
import React from "react";
import { pdf } from "@react-pdf/renderer";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { TemplatedPdf, resolveTemplate } = await import(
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

// Test on representative templates: wide (classic), narrow (sidebar-right).
const templateIds = ["classic", "sidebar-right"];

const outDir = path.resolve(__dirname, "combo-out");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const items = Array.from({ length: 4 }, (_, i) => ({
  id: `i${i}`, item_name: `Line item ${i + 1}`, description: null,
  quantity: 1, unit: "hr", unit_price: 100, discount: 0, amount: 100,
  notes: null, show_notes: false,
}));
const subtotal = 400;

for (const tid of templateIds) {
  const variant = resolveTemplate(tid);
  for (let mask = 0; mask < 8; mask++) {
    const showBank = !!(mask & 1);
    const showTerms = !!(mask & 2);
    const showDelivery = !!(mask & 4);
    const label = `${showBank ? "B" : "_"}${showTerms ? "T" : "_"}${showDelivery ? "D" : "_"}`;
    const doc = {
      kind: "invoice",
      number: "INV-2026-0001", date: "2026-07-17",
      dueLabel: "Due", dueDate: "2026-08-16",
      subject: "Website redesign proposal",
      contact_person: "Jane Doe",
      subtotal, discount: 0, total: subtotal,
      paid_amount: 0, balance_due: subtotal,
      notes: "Bank: DBS 123-456-789",
      terms: "Payment due within 30 days.",
      delivery: "Courier within 3 business days.",
      additional_note: null,
      show_bank: showBank, show_terms: showTerms, show_delivery: showDelivery,
      show_signature: false, show_seal: false,
    };
    const el = React.createElement(TemplatedPdf, {
      variant, company, client, doc, items, sym: "$", pos: "before",
    });
    const blob = await pdf(el).toBlob();
    const buf = Buffer.from(await blob.arrayBuffer());
    const fname = `${tid}__${label}.pdf`;
    fs.writeFileSync(path.join(outDir, fname), buf);
    console.log("wrote", fname);
  }
}
