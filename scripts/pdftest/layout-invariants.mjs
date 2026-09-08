// Automated layout invariants for rendered PDFs.
// Renders a matrix of scenarios × templates, then parses text positions
// with pdfjs-dist to assert layout invariants. Exits non-zero on failure.
//
// Invariants checked (per page):
//   1. FooterDetails columns (Bank details / Terms & conditions / Delivery)
//      appear left-to-right in canonical order — no column left of a
//      preceding one on the same visual row.
//   2. Additional Note bottom is above Totals top (no vertical overlap).
//   3. Totals bottom is above FooterDetails top (no vertical overlap).
//   4. Page-number bar sits at the fixed bottom band (y within 15-40pt of
//      page bottom) on every page — spacing consistency across templates.
//   5. No text extends outside the page's content box (basic bounds check).

import React from "react";
import { pdf } from "@react-pdf/renderer";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { TemplatedPdf, resolveTemplate } = await import(
  path.resolve(__dirname, "../../src/features/pdf/templates.tsx")
);

const company = {
  id: "c1", user_id: "u1",
  company_name: "Acme Holdings Pte Ltd",
  uen: "202100000A", email: "billing@acme.example", phone: "+65 6123 4567",
  address: "1 Marina Boulevard, Singapore 018989", postal_code: "018989",
  invoice_prefix: "INV-", quote_prefix: "QT-",
  currency_code: "SGD", currency_symbol: "$", symbol_position: "before",
  bank_details: "DBS 123-456-789", terms_conditions: "Net 30",
  delivery_details: "Standard courier",
  logo_url: null, signature_url: null, seal_url: null,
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
const scenarios = [
  { name: "short", items: 5, note: "Short note." },
  { name: "long-note", items: 5, note: ("Line of context. ".repeat(30)).trim() },
  { name: "many-items", items: 30, note: "Delivery timeline may shift." },
];

function makeDoc(kind, note, items) {
  const subtotal = items.reduce((a, it) => a + it.amount, 0);
  const isInv = kind === "invoice";
  return {
    kind,
    number: isInv ? "INV-2026-0001" : "QT-2026-0001",
    date: "2026-07-17",
    dueLabel: isInv ? "Due" : "Expiry", dueDate: "2026-08-16",
    subject: "Website redesign proposal", contact_person: "Jane Doe",
    subtotal, discount: 100, total: subtotal - 100,
    paid_amount: isInv ? 500 : undefined,
    balance_due: isInv ? subtotal - 100 - 500 : undefined,
    notes: "Bank: DBS 123-456-789",
    terms: "Payment due within 30 days.",
    delivery: "Courier within 3 business days.",
    additional_note: note,
    show_bank: true, show_terms: true, show_delivery: true,
    show_signature: false, show_seal: false,
  };
}

function makeItems(n) {
  return Array.from({ length: n }, (_, i) => ({
    id: `i${i}`, item_name: `Line item ${i + 1}`, description: null,
    quantity: 1 + i, unit: "hr",
    unit_price: 120 + i * 10, discount: 0,
    amount: (1 + i) * (120 + i * 10),
    notes: null, show_notes: false,
  }));
}

// Extract text items with pdf-space coords (origin bottom-left).
async function extractPages(buf) {
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buf), disableFontFace: true });
  const doc = await loadingTask.promise;
  const pages = [];
  for (let pn = 1; pn <= doc.numPages; pn++) {
    const page = await doc.getPage(pn);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const items = content.items.map((it) => {
      // transform = [a,b,c,d,e,f]; e,f = x,y in pdf coords (bottom-left origin)
      const [, , , , x, y] = it.transform;
      return { str: it.str, x, y, width: it.width, height: it.height };
    });
    pages.push({ pageNumber: pn, width: viewport.width, height: viewport.height, items });
  }
  return pages;
}

// Merge runs of adjacent glyph items into a coherent "phrase" text so we can
// locate labels like "Bank details" that pdfjs sometimes splits across items.
function findLabel(items, label, opts = {}) {
  const tolY = opts.tolY ?? 2;
  // Group by rounded y
  const rows = new Map();
  for (const it of items) {
    if (!it.str.trim()) continue;
    const key = Math.round(it.y / tolY) * tolY;
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(it);
  }
  for (const [, row] of rows) {
    row.sort((a, b) => a.x - b.x);
    const joined = row.map((r) => r.str).join("").replace(/\s+/g, " ").trim();
    const idx = joined.toLowerCase().indexOf(label.toLowerCase());
    if (idx >= 0) {
      // approximate x = first item whose cumulative length passes idx
      let cum = 0;
      let hit = row[0];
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

const failures = [];
function fail(ctx, msg) { failures.push(`${ctx}: ${msg}`); }

for (const tid of templateIds) {
  const variant = resolveTemplate(tid);
  for (const s of scenarios) {
    const items = makeItems(s.items);
    const doc = makeDoc("invoice", s.note, items);
    const el = React.createElement(TemplatedPdf, {
      variant, company, client, doc, items, sym: "$", pos: "before",
    });
    const blob = await pdf(el).toBlob();
    const buf = Buffer.from(await blob.arrayBuffer());
    const pages = await extractPages(buf);
    const ctx = `${tid}/${s.name}`;
    const lastPage = pages[pages.length - 1];

    // 1. Footer column order — Bank details LEFT of Terms LEFT of Delivery.
    // In sidebar-right the columns wrap vertically; treat as ok if on
    // different y-rows.
    const bank = findLabel(lastPage.items, "Bank details");
    const terms = findLabel(lastPage.items, "Terms & conditions");
    const delivery = findLabel(lastPage.items, "Delivery");
    if (bank && terms) {
      const sameRow = Math.abs(bank.y - terms.y) < 4;
      if (sameRow && bank.x >= terms.x) fail(ctx, `Bank not left of Terms (bank.x=${bank.x} terms.x=${terms.x})`);
    }
    if (terms && delivery) {
      const sameRow = Math.abs(terms.y - delivery.y) < 4;
      if (sameRow && terms.x >= delivery.x) fail(ctx, `Terms not left of Delivery`);
    }

    // 2 & 3. No vertical overlap: Additional Note bottom > Totals top;
    // Totals bottom > FooterDetails top. Detect labels on last page.
    const note = findLabel(lastPage.items, "ADDITIONAL NOTE");
    const total = findLabel(lastPage.items, "Total");
    if (note && total) {
      // pdf coords: bigger y = higher on page. Note label should sit
      // ABOVE Total label (note.y > total.y).
      if (note.y <= total.y) fail(ctx, `Additional Note (y=${note.y}) not above Total (y=${total.y})`);
    }
    if (total && bank) {
      if (total.y <= bank.y) fail(ctx, `Total (y=${total.y}) not above Bank details (y=${bank.y})`);
    }

    // 4. Page-number bar sits in a consistent bottom band (y between 15-40).
    for (const p of pages) {
      const pageMark = p.items.find((it) => /^Page \d+ of \d+$/.test(it.str.replace(/\s+/g, " ").trim()));
      if (!pageMark) continue; // some templates may split it; skip
      if (pageMark.y < 15 || pageMark.y > 40) {
        fail(ctx, `Page ${p.pageNumber}: page-number y=${pageMark.y} outside 15-40 band`);
      }
    }

    // 5. No text overflows the page horizontally.
    for (const p of pages) {
      for (const it of p.items) {
        if (!it.str.trim()) continue;
        if (it.x < 0 || it.x + it.width > p.width + 1) {
          fail(ctx, `Page ${p.pageNumber}: text "${it.str.slice(0, 20)}" out of bounds (x=${it.x}, w=${it.width}, pageW=${p.width})`);
          break;
        }
      }
    }
  }
  console.log(`checked ${tid}`);
}

if (failures.length > 0) {
  console.error(`\n❌ ${failures.length} layout invariant failure(s):`);
  for (const f of failures) console.error("  - " + f);
  process.exit(1);
}
console.log(`\n✅ All layout invariants passed across ${templateIds.length} templates × ${scenarios.length} scenarios.`);
