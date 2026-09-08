// Full sig+seal render across 10 templates × 2 content sizes (compact & long)
// with layout invariant checks. Emits a pass/fail table.
import React from "react";
import { pdf } from "@react-pdf/renderer";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { execSync } from "child_process";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { TemplatedPdf, resolveTemplate } = await import(
  path.resolve(__dirname, "../../src/features/pdf/templates.tsx")
);

const PNG1x1 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4//8/AwAI/AL+XJ/PIAAAAABJRU5ErkJggg==";
const company = {
  id: "c1", user_id: "u1", company_name: "Acme Holdings Pte Ltd",
  uen: "202100000A", email: "billing@acme.example", phone: "+65 6123 4567",
  address: "1 Marina Boulevard, Singapore 018989", postal_code: "018989",
  invoice_prefix: "INV-", quote_prefix: "QT-",
  currency_code: "SGD", currency_symbol: "$", symbol_position: "before",
  bank_details: "DBS 123-456-789", terms_conditions: "Net 30",
  delivery_details: "Standard courier",
  logo_url: null, signature_url: PNG1x1, seal_url: PNG1x1,
  pdf_template: "classic", created_at: "", updated_at: "",
};
const client = {
  id: "cl1", company_id: "c1", client_name: "Zenith Manufacturing Corporation",
  contact_person: "Jane Doe", email: "ap@zenith.example", phone: "+65 6222 3333",
  address: "88 Jurong East Street 21, Singapore 609601", postal_code: "609601",
  notes: null, deleted_at: null, created_at: "", updated_at: "",
};

const templateIds = [
  "classic", "modern-slim", "bold-header", "sidebar-left", "sidebar-right",
  "minimal-mono", "boxed", "serif-formal", "compact-dense", "banner-top",
];
const scenarios = [
  { name: "compact", items: 3, note: "Short note." },
  { name: "long",    items: 28, note: ("Extra context. ".repeat(20)).trim() },
];

function makeItems(n) {
  return Array.from({ length: n }, (_, i) => ({
    id: `i${i}`, item_name: `Line item ${i + 1}`, description: null,
    quantity: 1 + (i % 4), unit: "hr",
    unit_price: 120 + i * 5, discount: 0,
    amount: (1 + (i % 4)) * (120 + i * 5),
    notes: null, show_notes: false,
  }));
}

async function extractPages(buf) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), disableFontFace: true }).promise;
  const pages = [];
  for (let pn = 1; pn <= doc.numPages; pn++) {
    const page = await doc.getPage(pn);
    const vp = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const items = content.items.map((it) => {
      const [, , , , x, y] = it.transform;
      return { str: it.str, x, y, width: it.width, height: it.height };
    });
    pages.push({ pageNumber: pn, width: vp.width, height: vp.height, items });
  }
  return pages;
}

function findLabel(items, label, tolY = 2) {
  const rows = new Map();
  for (const it of items) {
    if (!it.str.trim()) continue;
    const k = Math.round(it.y / tolY) * tolY;
    if (!rows.has(k)) rows.set(k, []);
    rows.get(k).push(it);
  }
  for (const [, row] of rows) {
    row.sort((a, b) => a.x - b.x);
    const joined = row.map((r) => r.str).join("").replace(/\s+/g, " ").trim();
    const idx = joined.toLowerCase().indexOf(label.toLowerCase());
    if (idx >= 0) {
      let cum = 0, hit = row[0];
      for (const r of row) {
        const s = r.str.replace(/\s+/g, " ");
        if (cum + s.length > idx) { hit = r; break; }
        cum += s.length;
      }
      return { x: hit.x, y: hit.y };
    }
  }
  return null;
}

function checkPdf(pages, ctx) {
  const issues = [];
  const last = pages[pages.length - 1];
  const bank = findLabel(last.items, "Bank details");
  const terms = findLabel(last.items, "Terms & conditions");
  const delivery = findLabel(last.items, "Delivery");
  if (bank && terms && Math.abs(bank.y - terms.y) < 4 && bank.x >= terms.x)
    issues.push("Bank not left of Terms");
  if (terms && delivery && Math.abs(terms.y - delivery.y) < 4 && terms.x >= delivery.x)
    issues.push("Terms not left of Delivery");
  const note = findLabel(last.items, "ADDITIONAL NOTE");
  const total = findLabel(last.items, "Total");
  if (note && total && note.y <= total.y) issues.push("Note overlaps Total");
  if (total && bank && total.y <= bank.y) issues.push("Total overlaps Bank");
  // signature row: find "Authorised" label on last page and ensure it sits
  // below Total but above page-number band.
  const sig = findLabel(last.items, "Authorised signatory");
  const accepted = findLabel(last.items, "Accepted By");
  const seal = findLabel(last.items, "Company Seal");
  if (sig && total && sig.y >= total.y) issues.push("Signature above Total");
  // sig row items should share ~same y (grouped container)
  if (sig && accepted && Math.abs(sig.y - accepted.y) > 6)
    issues.push(`Signature/Accepted mis-aligned Δy=${(sig.y-accepted.y).toFixed(1)}`);
  if (accepted && seal && Math.abs(accepted.y - seal.y) > 6)
    issues.push(`Accepted/Seal mis-aligned Δy=${(accepted.y-seal.y).toFixed(1)}`);
  // page-number band
  for (const p of pages) {
    const pm = p.items.find((it) => /^Page \d+ of \d+$/.test(it.str.replace(/\s+/g," ").trim()));
    if (pm && (pm.y < 15 || pm.y > 40))
      issues.push(`p${p.pageNumber} pageNum y=${pm.y.toFixed(1)} out of band`);
  }
  // horizontal bounds
  for (const p of pages) {
    for (const it of p.items) {
      if (!it.str.trim()) continue;
      if (it.x < -1 || it.x + it.width > p.width + 1) {
        issues.push(`p${p.pageNumber} overflow "${it.str.slice(0,15)}"`);
        break;
      }
    }
  }
  return { ctx, pages: pages.length, issues };
}

const outDir = path.resolve(__dirname, "sig-report-out");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(path.join(outDir, "img"), { recursive: true });

const results = [];
for (const tid of templateIds) {
  const variant = resolveTemplate(tid);
  for (const s of scenarios) {
    const items = makeItems(s.items);
    const subtotal = items.reduce((a, it) => a + it.amount, 0);
    const doc = {
      kind: "invoice", number: "INV-2026-0001", date: "2026-07-17",
      dueLabel: "Due", dueDate: "2026-08-16",
      subject: "Website redesign proposal", contact_person: "Jane Doe",
      subtotal, discount: 0, total: subtotal,
      paid_amount: 0, balance_due: subtotal,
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
    const pdfPath = path.join(outDir, `${tid}__${s.name}.pdf`);
    fs.writeFileSync(pdfPath, buf);
    const pages = await extractPages(buf);
    const r = checkPdf(pages, `${tid}/${s.name}`);
    results.push(r);
    try {
      execSync(`pdftoppm -jpeg -r 90 "${pdfPath}" "${path.join(outDir,"img",`${tid}__${s.name}`)}"`);
    } catch {}
  }
}

// Report
const pad = (s, n) => (s + " ".repeat(n)).slice(0, n);
console.log("\n=== SIGNATURE + SEAL FULL RENDER REPORT ===\n");
console.log(pad("TEMPLATE/SCENARIO", 32), pad("PAGES", 7), "RESULT");
console.log("-".repeat(70));
let passed = 0, failed = 0;
for (const r of results) {
  const ok = r.issues.length === 0;
  ok ? passed++ : failed++;
  console.log(
    pad(r.ctx, 32),
    pad(String(r.pages), 7),
    ok ? "PASS ✓" : `FAIL ✗ — ${r.issues.join("; ")}`,
  );
}
console.log("-".repeat(70));
console.log(`Total: ${results.length} | Passed: ${passed} | Failed: ${failed}`);
console.log(`\nPDFs: ${outDir}\nImages: ${path.join(outDir,"img")}`);
if (failed) process.exit(1);
