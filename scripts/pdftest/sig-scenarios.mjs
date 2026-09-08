// Verify signature-row (Authorised signatory / Accepted By / Company Seal)
// placement across content-fill scenarios and page geometries.
//
// Scenarios (item counts):
//   short    — few items, lots of empty space → row pinned to bottom
//   medium   — half-page items → row still pinned to bottom of page 1
//   full     — items nearly fill the page → row still on last page, near bottom
//   overflow — items spill onto a second page → row flows to last page
//
// Geometries: A4 × {portrait, landscape} and Letter × {portrait, landscape}.
//
// The pinning invariant that must hold across every geometry: when the last
// page has meaningful empty space above the signature row, the caption Y
// coordinates should sit at the SAME distance from the bottom of the page
// regardless of page size or orientation. That distance is a property of
// paddingBottom + fixed footer height, not of page height.
import React from "react";
import { pdf } from "@react-pdf/renderer";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { TemplatedPdf, resolveTemplate } = await import(
  path.resolve(__dirname, "../../src/features/pdf/templates.tsx")
);
const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

const PNG1x1 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4//8/AwAI/AL+XJ/PIAAAAABJRU5ErkJggg==";

const company = {
  id: "c1", user_id: "u1",
  company_name: "Acme Holdings Pte Ltd",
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

const scenarios = {
  short:    { count: 2  },
  medium:   { count: 10 },
  full:     { count: 22 },
  overflow: { count: 60 },
};

const geometries = [
  { pageSize: "A4",     orientation: "portrait"  },
  { pageSize: "A4",     orientation: "landscape" },
  { pageSize: "LETTER", orientation: "portrait"  },
  { pageSize: "LETTER", orientation: "landscape" },
];

const makeItems = (n) =>
  Array.from({ length: n }, (_, i) => ({
    id: `i${i}`, item_name: `Line item ${i + 1}`,
    description: "Professional services rendered for the period",
    quantity: 1, unit: "hr", unit_price: 100, discount: 0, amount: 100,
    notes: null, show_notes: false,
  }));

const outDir = path.resolve(__dirname, "sig-scenarios-out");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

async function analyze(bytes) {
  const data = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const doc = await pdfjs.getDocument({ data, disableFontFace: true }).promise;
  const page = await doc.getPage(doc.numPages);
  const vp = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  // Loose caption match: narrow templates wrap "Authorised signatory" and
  // truncate "Company Seal" to "Seal", so match distinctive tokens.
  const tokens = { signatory: "signatory", accepted: "Accepted By", seal: "Seal" };
  const found = {};
  let topY = 0;
  for (const item of content.items) {
    const s = item.str.trim();
    if (!s) continue;
    topY = Math.max(topY, item.transform[5]);
    for (const [key, needle] of Object.entries(tokens)) {
      if (!found[key] && s.includes(needle)) found[key] = item.transform[5];
    }
  }
  return { numPages: doc.numPages, pageHeight: vp.height, found, topY };
}

const rows = [];
// Track bottom-pinned Y per (template, scenario) across geometries.
const pinnedByCase = new Map();

for (const tid of templateIds) {
  const variant = resolveTemplate(tid);
  for (const [name, { count }] of Object.entries(scenarios)) {
    const items = makeItems(count);
    for (const geom of geometries) {
      const docData = {
        kind: "invoice", number: `INV-${name}-${tid}`,
        date: "2026-07-17", dueLabel: "Due", dueDate: "2026-08-16",
        subject: `Scenario: ${name}`, contact_person: "Jane Doe",
        subtotal: count * 100, discount: 0, total: count * 100,
        paid_amount: 0, balance_due: count * 100,
        notes: "Bank: DBS 123-456-789",
        terms: "Payment due within 30 days.",
        delivery: "Courier within 3 business days.",
        additional_note: null,
        show_bank: true, show_terms: true, show_delivery: true,
        show_signature: true, show_seal: true,
      };
      const el = React.createElement(TemplatedPdf, {
        variant, company, client, doc: docData, items, sym: "$", pos: "before",
        pageSize: geom.pageSize, orientation: geom.orientation,
      });
      const blob = await pdf(el).toBlob();
      const bytes = Buffer.from(await blob.arrayBuffer());
      const geomTag = `${geom.pageSize}-${geom.orientation}`;
      fs.writeFileSync(path.join(outDir, `${tid}-${name}-${geomTag}.pdf`), bytes);
      const info = await analyze(bytes);
      const ys = Object.values(info.found);
      const minY = ys.length ? Math.min(...ys) : null;
      const captionsFound = ys.length;

      const onLastPage = captionsFound === 3;
      // Bottom band scales with page height so landscape doesn't false-flag.
      const bottomBand = info.pageHeight * 0.25;
      const isPinned = minY !== null && minY < bottomBand;
      const roomAbove = info.topY - (minY ?? 0) > info.pageHeight * 0.4;
      const pinningOk = !roomAbove || isPinned;

      const status = onLastPage && pinningOk ? "PASS" : "FAIL";
      rows.push({
        template: tid, scenario: name, geom: geomTag,
        pages: info.numPages, captions: `${captionsFound}/3`,
        minY: minY?.toFixed(0) ?? "-",
        pinned: isPinned ? "yes" : "no",
        status,
      });

      if (isPinned && minY !== null) {
        const key = `${tid}|${name}`;
        if (!pinnedByCase.has(key)) pinnedByCase.set(key, []);
        pinnedByCase.get(key).push({ geom: geomTag, minY });
      }
    }
  }
}

console.table(rows);

// Consistency assertion: for any (template, scenario) that pins across
// multiple geometries, the bottom Y should be identical (< 1pt spread).
// This proves the signature-row distance-from-bottom is geometry-independent.
const consistency = [];
let inconsistent = 0;
for (const [key, list] of pinnedByCase) {
  if (list.length < 2) continue;
  const ys = list.map((x) => x.minY);
  const spread = Math.max(...ys) - Math.min(...ys);
  const ok = spread < 1;
  if (!ok) inconsistent++;
  consistency.push({
    case: key,
    geometries: list.length,
    minY_spread_pt: spread.toFixed(2),
    status: ok ? "CONSISTENT" : "DRIFT",
  });
}

console.log("\nBottom-pinned Y consistency across geometries:");
console.table(consistency);

const failed = rows.filter((r) => r.status === "FAIL");
if (failed.length || inconsistent) {
  console.error(`\n${failed.length} placement failure(s), ${inconsistent} consistency drift(s)`);
  process.exit(1);
}
console.log(`\nAll ${rows.length} placements passed; signature-row Y consistent across all ${geometries.length} geometries.`);
console.log(`PDFs in ${outDir}`);
