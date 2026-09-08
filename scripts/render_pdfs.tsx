import React from "react";
import ReactPDF from "@react-pdf/renderer";
import { TemplatedPdf, TEMPLATES, type PdfTemplateId } from "../src/features/pdf/templates";

const company: any = {
  company_name: "Acme Co", email: "hi@acme.co", phone: "555", address: "1 Way",
  logo_url: null, signature_url: "https://via.placeholder.com/200x60.png", seal_url: "https://via.placeholder.com/80x80.png",
  bank_details: "Bank X", terms_conditions: "Net 30", delivery_details: "-",
};
const client: any = { client_name: "Client Ltd", email: "c@c.co", phone: "1", address: "2 St", contact_person: null };
const doc: any = {
  kind: "invoice", number: "INV-001", date: "2026-07-17", dueLabel: "Due", dueDate: "2026-08-17",
  subject: "Test", subtotal: 100, discount: 0, total: 100, paid_amount: 0, balance_due: 100,
  notes: null, terms: null, delivery: null,
  show_bank: true, show_terms: true, show_delivery: true, show_signature: true, show_seal: true,
  status: "draft",
};
const items = [{ id: "1", item_name: "Item A", description: null, quantity: 1, unit: null, unit_price: 100, discount: 0, amount: 100, notes: null, show_notes: false }];

async function main() {
  for (const id of Object.keys(TEMPLATES) as PdfTemplateId[]) {
    const variant = TEMPLATES[id];
    await ReactPDF.render(
      React.createElement(TemplatedPdf, { variant, company, client, doc, items, sym: "$", pos: "before" }),
      `/tmp/pdfcheck/${id}.pdf`
    );
    console.log("rendered", id);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
