// Render a sample with signature + seal enabled to visually verify the
// signature row is grouped as one container at the bottom footer.
import React from "react";
import { pdf } from "@react-pdf/renderer";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { TemplatedPdf, resolveTemplate } = await import(
  path.resolve(__dirname, "../../src/features/pdf/templates.tsx")
);

// Tiny 1x1 PNG data URIs for signature/seal placeholders.
const PNG1x1 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4//8/AwAI/AL+XJ/PIAAAAABJRU5ErkJggg==";

const company = {
  id: "c1", user_id: "u1",
  company_name: "Acme Holdings Pte Ltd",
  uen: "202100000A", email: "billing@acme.example", phone: "+65 6123 4567",
  address: "1 Marina Boulevard, Singapore 018989", postal_code: "018989",
  invoice_prefix: "INV-", quote_prefix: "QT-",
  currency_code: "SGD", currency_symbol: "$", symbol_position: "before",
  bank_details: "DBS 123-456-789", terms_conditions: "Net 30",
  delivery_details: "Standard courier",
  logo_url: null,
  signature_url: PNG1x1,
  seal_url: PNG1x1,
  pdf_template: "classic", created_at: "", updated_at: "",
};
const client = {
  id: "cl1", company_id: "c1",
  client_name: "Zenith Manufacturing Corporation",
  contact_person: "Jane Doe", email: "ap@zenith.example", phone: "+65 6222 3333",
  address: "88 Jurong East Street 21, Singapore 609601", postal_code: "609601",
  notes: null, deleted_at: null, created_at: "", updated_at: "",
};

const templateIds = [
  "classic", "modern-slim", "bold-header", "sidebar-left", "sidebar-right",
  "minimal-mono", "boxed", "serif-formal", "compact-dense", "banner-top",
];

const outDir = path.resolve(__dirname, "sig-out");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const items = Array.from({ length: 4 }, (_, i) => ({
  id: `i${i}`, item_name: `Line item ${i + 1}`, description: null,
  quantity: 1, unit: "hr", unit_price: 100, discount: 0, amount: 100,
  notes: null, show_notes: false,
}));

for (const tid of templateIds) {
  const variant = resolveTemplate(tid);
  const doc = {
    kind: "invoice", number: "INV-2026-0001", date: "2026-07-17",
    dueLabel: "Due", dueDate: "2026-08-16",
    subject: "Website redesign proposal", contact_person: "Jane Doe",
    subtotal: 400, discount: 0, total: 400,
    paid_amount: 0, balance_due: 400,
    notes: "Bank: DBS 123-456-789",
    terms: "Payment due within 30 days.",
    delivery: "Courier within 3 business days.",
    additional_note: null,
    show_bank: true, show_terms: true, show_delivery: true,
    show_signature: true, show_seal: true,
  };
  const el = React.createElement(TemplatedPdf, {
    variant, company, client, doc, items, sym: "$", pos: "before",
  });
  const blob = await pdf(el).toBlob();
  fs.writeFileSync(path.join(outDir, `${tid}.pdf`), Buffer.from(await blob.arrayBuffer()));
  console.log("wrote", tid);
}
