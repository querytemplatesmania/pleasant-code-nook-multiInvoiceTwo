// High-load stress test.
//
// Renders every template with 80–100 line items — most rows carry long
// multi-line notes — then parses every rendered PDF with `pdftotext
// -bbox-layout` to verify:
//
//   1. The Totals block does NOT overlap the last table row above it
//      (bottom of last "amount" cell must sit clearly above "Subtotal").
//   2. The Totals block does NOT overlap the fixed footer below it
//      (bottom of "Total" / "Balance due" must sit clearly above the first
//      footer word — "Bank" / "Terms" / "Delivery" / "Page N of M" / etc.).
//
// Fails with a non-zero exit code and a per-template report if any
// template violates either invariant. Writes rendered PDFs to
// scripts/pdftest/stress-out/ for manual inspection.

import React from "react";
import { pdf } from "@react-pdf/renderer";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { execFileSync } from "child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const templatesPath = path.resolve(__dirname, "../../src/features/pdf/templates.tsx");
const { TEMPLATES, TemplatedPdf, resolveTemplate } = await import(templatesPath);

const outDir = path.resolve(__dirname, "stress-out");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

// Minimum vertical gap (points) required between blocks. Anything smaller
// counts as visual collision.
const MIN_GAP_PT = 4;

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
  contact_person: "Ms Ada Lovelace",
  email: "ap@zenith.example", phone: "+65 6222 3333",
  address: "88 Jurong East Street 21, #05-12, Singapore 609601",
  postal_code: "609601", notes: null, deleted_at: null,
  created_at: "", updated_at: "",
};

const LONG_NOTE =
  "Note: subcontractor labor rates, on-site provisioning, after-hours support windows, and a full breakdown of the deliverables that shipped this cycle including QA, deployment, and post-release monitoring.";

function makeItems(n) {
  return Array.from({ length: n }, (_, i) => ({
    id: `i${i}`,
    item_name: `Line item ${i + 1} — long descriptive title covering scope`,
    description: null,
    quantity: 1 + (i % 9),
    unit: "hr",
    unit_price: 120 + (i % 15) * 10,
    discount: 0,
    amount: (1 + (i % 9)) * (120 + (i % 15) * 10),
    // Roughly half the rows carry a tall multi-line note.
    notes: i % 2 === 0 ? LONG_NOTE : null,
    show_notes: i % 2 === 0,
  }));
}

// Parse `pdftotext -bbox-layout` XHTML. Returns an array (per page) of
// { number, words: [{ text, xMin, yMin, xMax, yMax }] }.
function parseBbox(pdfPath) {
  const xml = execFileSync("pdftotext", ["-bbox-layout", pdfPath, "-"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  const pages = [];
  const pageRe = /<page[^>]*width="([\d.]+)"[^>]*height="([\d.]+)"[^>]*>([\s\S]*?)<\/page>/g;
  let m;
  let pageIdx = 0;
  while ((m = pageRe.exec(xml))) {
    pageIdx += 1;
    const body = m[3];
    const words = [];
    const wordRe = /<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g;
    let w;
    while ((w = wordRe.exec(body))) {
      words.push({
        xMin: +w[1], yMin: +w[2], xMax: +w[3], yMax: +w[4],
        text: w[5].trim(),
      });
    }
    pages.push({ number: pageIdx, width: +m[1], height: +m[2], words });
  }
  return pages;
}

// On a given page, find the Totals block bounds (yMin of "Subtotal" label /
// yMax of last totals row) and the two neighboring reference lines:
//   - lastRowYMax : bottom Y of the row immediately above Totals (a table
//     row will always have "$" or a currency amount).
//   - footerYMin  : top Y of the first footer word below Totals.
//
// Uses word text matches for anchor points and picks the closest matching
// candidates in the vertical dimension.
function findTotalsMetrics(page) {
  const words = page.words;
  const subtotal = words.find((w) => w.text === "Subtotal");
  if (!subtotal) return null;

  // Bottom row of totals: "Total" grand row, then optional Paid / Balance.
  // Pick the LAST word matching one of these labels on the same page.
  const bottomLabels = new Set(["Total", "Paid", "due"]); // "Balance due" splits into two words
  let totalsBottomY = subtotal.yMax;
  for (const w of words) {
    if (w.yMin >= subtotal.yMin && bottomLabels.has(w.text)) {
      totalsBottomY = Math.max(totalsBottomY, w.yMax);
    }
  }

  // Row immediately above: the last "$" amount whose yMax < Subtotal yMin.
  // Item rows always render dollar-prefixed amounts.
  let lastRowYMax = -Infinity;
  for (const w of words) {
    if (w.yMax < subtotal.yMin - 0.5 && /^\$?[\d,]+\.\d{2}$/.test(w.text)) {
      lastRowYMax = Math.max(lastRowYMax, w.yMax);
    }
  }

  // Footer top: earliest footer-word yMin below totalsBottomY. Match the
  // stable, template-independent footer strings used by templates.tsx.
  const footerAnchors = new Set([
    "Bank", "Terms", "Delivery", "Thank", "Authorised", "Page", "Company",
  ]);
  let footerYMin = Infinity;
  for (const w of words) {
    if (w.yMin > totalsBottomY + 0.5 && footerAnchors.has(w.text)) {
      footerYMin = Math.min(footerYMin, w.yMin);
    }
  }

  return {
    subtotalYMin: subtotal.yMin,
    totalsBottomY,
    lastRowYMax,
    footerYMin,
  };
}

async function renderTemplate(id, itemCount) {
  const variant = resolveTemplate(id);
  const items = makeItems(itemCount);
  const subtotal = items.reduce((s, it) => s + it.amount, 0);
  const discount = 500;
  const total = subtotal - discount;
  const doc = {
    kind: "invoice",
    number: "INV-STRESS-0001", date: "2026-07-17",
    dueLabel: "Due", dueDate: "2026-08-16",
    subject: "High-load stress test — many long-noted line items",
    contact_person: "Ms Ada Lovelace",
    subtotal, discount, total,
    paid_amount: 1000, balance_due: total - 1000,
    notes: "Bank: DBS 123-456-789",
    terms: "Payment due within 30 days. Late payment attracts 1.5% monthly interest.",
    delivery: "Courier within 3 business days.",
    show_bank: true, show_terms: true, show_delivery: true,
    show_signature: false, show_seal: false,
  };
  const el = React.createElement(TemplatedPdf, {
    variant, company, client, doc, items, sym: "$", pos: "before",
  });
  const blob = await pdf(el).toBlob();
  const buf = Buffer.from(await blob.arrayBuffer());
  const file = path.join(outDir, `${id}__${itemCount}items.pdf`);
  fs.writeFileSync(file, buf);
  return file;
}

const ITEM_COUNTS = [80, 90, 100];
const failures = [];

for (const id of Object.keys(TEMPLATES)) {
  for (const n of ITEM_COUNTS) {
    const file = await renderTemplate(id, n);
    const pages = parseBbox(file);
    // Totals appears on the last page.
    const last = pages[pages.length - 1];
    const metrics = findTotalsMetrics(last);
    if (!metrics) {
      failures.push({ id, n, reason: "Totals block not found on last page" });
      console.log(`FAIL ${id} @ ${n} items — Totals not found`);
      continue;
    }
    const { subtotalYMin, totalsBottomY, lastRowYMax, footerYMin } = metrics;
    const gapAbove = subtotalYMin - lastRowYMax;
    const gapBelow = footerYMin - totalsBottomY;
    const problems = [];
    if (Number.isFinite(lastRowYMax) && gapAbove < MIN_GAP_PT) {
      problems.push(`overlap with last row: gap=${gapAbove.toFixed(2)}pt (< ${MIN_GAP_PT})`);
    }
    if (Number.isFinite(footerYMin) && gapBelow < MIN_GAP_PT) {
      problems.push(`overlap with footer: gap=${gapBelow.toFixed(2)}pt (< ${MIN_GAP_PT})`);
    }
    if (problems.length) {
      failures.push({ id, n, reason: problems.join("; "), file });
      console.log(`FAIL ${id} @ ${n} items — ${problems.join("; ")}`);
    } else {
      console.log(
        `PASS ${id} @ ${n} items — gapAbove=${gapAbove.toFixed(1)}pt, gapBelow=${gapBelow.toFixed(1)}pt, pages=${pages.length}`,
      );
    }
  }
}

if (failures.length) {
  console.error(`\n${failures.length} stress-test failure(s):`);
  for (const f of failures) {
    console.error(`  - ${f.id} @ ${f.n} items: ${f.reason}${f.file ? ` (${f.file})` : ""}`);
  }
  process.exit(1);
}
console.log(`\nAll ${Object.keys(TEMPLATES).length * ITEM_COUNTS.length} stress renders passed.`);
