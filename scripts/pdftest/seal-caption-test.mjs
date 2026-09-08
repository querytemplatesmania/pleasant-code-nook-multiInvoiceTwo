// Verify the "Company Seal" (and "Authorised signatory") captions render as
// a single unbroken line, kept together with their image on the same page.
import React from "react";
import { pdf } from "@react-pdf/renderer";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { execFileSync } from "child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const templatesPath = path.resolve(__dirname, "../../src/features/pdf/templates.tsx");
const { TEMPLATES, TemplatedPdf } = await import(templatesPath);

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAQAAAC1+jfqAAAAEUlEQVR42mNk+M9QzwAEjDAGABCTAsBQ2Ge4AAAAAElFTkSuQmCC";

const company = {
  id: "c1", user_id: "u1", company_name: "Acme Co", uen: "1",
  email: "a@a", phone: "1", address: "addr", postal_code: "1",
  invoice_prefix: "INV-", quote_prefix: "QT-",
  currency_code: "SGD", currency_symbol: "$", symbol_position: "before",
  bank_details: "DBS 123-456-789", terms_conditions: "Net 30", delivery_details: "Courier",
  logo_url: null, signature_url: PNG, seal_url: PNG,
  pdf_template: "classic", created_at: "", updated_at: "",
};
const client = {
  id: "cl1", company_id: "c1", client_name: "Zenith",
  contact_person: "Ada", email: "a@z", phone: "1",
  address: "a", postal_code: "1", notes: null, deleted_at: null,
  created_at: "", updated_at: "",
};

function makeItems(n) {
  return Array.from({ length: n }, (_, i) => ({
    id: `i${i}`, item_name: `Item ${i + 1}`, description: null,
    quantity: 1, unit: "hr", unit_price: 100, discount: 0, amount: 100,
    notes: null, show_notes: false,
  }));
}

const outDir = path.resolve(__dirname, "seal-out");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

function parseBboxPages(pdfPath) {
  const xml = execFileSync("pdftotext", ["-bbox-layout", pdfPath, "-"], {
    encoding: "utf8", maxBuffer: 32 * 1024 * 1024,
  });
  const pages = [];
  const pageRe = /<page[^>]*>([\s\S]*?)<\/page>/g;
  const wordRe = /<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g;
  let pm;
  while ((pm = pageRe.exec(xml))) {
    const words = [];
    wordRe.lastIndex = 0;
    let w;
    while ((w = wordRe.exec(pm[1]))) {
      words.push({ xMin: +w[1], yMin: +w[2], xMax: +w[3], yMax: +w[4], text: w[5] });
    }
    pages.push(words);
  }
  return pages;
}

const failures = [];

for (const variant of Object.values(TEMPLATES)) {
  for (const n of [80, 100]) {
    const items = makeItems(n);
    const subtotal = items.reduce((s, it) => s + it.amount, 0);
    const doc = {
      kind: "invoice", number: "INV-SEAL-0001", date: "2026-07-17",
      dueLabel: "Due", dueDate: "2026-08-16",
      subject: "Caption keep-together verification",
      contact_person: "Ada Lovelace",
      subtotal, discount: 0, total: subtotal,
      paid_amount: 0, balance_due: subtotal,
      notes: "Bank: DBS 123-456-789",
      terms: "Net 30",
      delivery: "Courier",
      show_bank: true, show_terms: true, show_delivery: true,
      show_signature: true, show_seal: true,
    };
    const el = React.createElement(TemplatedPdf, {
      variant, company, client, doc, items, sym: "$", pos: "before",
    });
    const blob = await pdf(el).toBlob();
    const buf = Buffer.from(await blob.arrayBuffer());
    const file = path.join(outDir, `${variant.id}__${n}items.pdf`);
    fs.writeFileSync(file, buf);

    const pages = parseBboxPages(file);
    let sealOK = false, sigOK = false;
    const problems = [];
    for (let pIdx = 0; pIdx < pages.length; pIdx++) {
      const words = pages[pIdx];
      // "Company Seal" must appear as two adjacent words on one line.
      for (let i = 0; i < words.length - 1; i++) {
        if (words[i].text === "Company" && words[i + 1].text === "Seal") {
          const a = words[i], b = words[i + 1];
          const sameLine = Math.abs(a.yMin - b.yMin) < 2 && Math.abs(a.yMax - b.yMax) < 2;
          if (!sameLine) problems.push(`page ${pIdx + 1}: "Company Seal" split across lines`);
          else sealOK = true;
        }
        if (words[i].text === "Authorised" && words[i + 1].text === "signatory") {
          const a = words[i], b = words[i + 1];
          const sameLine = Math.abs(a.yMin - b.yMin) < 2 && Math.abs(a.yMax - b.yMax) < 2;
          if (!sameLine) problems.push(`page ${pIdx + 1}: "Authorised signatory" split across lines`);
          else sigOK = true;
        }
      }
      // Orphan "Seal" not preceded by "Company" on the same line = wrap/split.
      for (let i = 0; i < words.length; i++) {
        if (words[i].text === "Seal") {
          const prev = words[i - 1];
          const ok = prev && prev.text === "Company" && Math.abs(prev.yMin - words[i].yMin) < 2;
          if (!ok) problems.push(`page ${pIdx + 1}: orphan "Seal" (prev="${prev?.text ?? "∅"}")`);
        }
      }
    }
    if (!sealOK) problems.push(`"Company Seal" caption not found`);
    if (!sigOK) problems.push(`"Authorised signatory" caption not found`);

    if (problems.length) {
      failures.push({ id: variant.id, n, problems });
      console.log(`FAIL ${variant.id} @ ${n} items — ${problems.join("; ")}`);
    } else {
      console.log(`PASS ${variant.id} @ ${n} items — captions intact on same line`);
    }
  }
}

if (failures.length) {
  console.error(`\n${failures.length} seal caption failure(s):`);
  for (const f of failures) console.error(`  - ${f.id} @ ${f.n}: ${f.problems.join("; ")}`);
  process.exit(1);
}
console.log(`\nAll seal/signature caption renders passed.`);
