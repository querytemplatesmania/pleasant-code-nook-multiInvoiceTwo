import type { Company, Client, Invoice, InvoiceItem, Payment, Quote, QuoteItem } from "@/lib/db";
import {
  TemplatedPdf, toDocInvoice, toDocQuote, toPdfItems, resolveTemplate, PaymentsBlock,
  type PdfPageSize, type PdfOrientation,
} from "./templates";

/**
 * Thin wrappers that resolve the active template (invoice → invoice.pdf_template →
 * company.pdf_template → "classic") and hand off to the shared TemplatedPdf.
 *
 * `pageSize` / `orientation` are optional overrides. Defaults preserve the
 * previous A4-portrait behaviour; the shared layout keeps identical
 * paddingTop/paddingBottom on every page size so the signature row pins to
 * the same distance from the bottom edge.
 */

export function InvoicePdf({ inv, items, company, client, payments, pageSize, orientation }: {
  inv: Invoice; items: InvoiceItem[]; company: Company; client: Client; payments: Payment[];
  pageSize?: PdfPageSize; orientation?: PdfOrientation;
}) {
  const variant = resolveTemplate(inv.pdf_template ?? company.pdf_template);
  const sym = company.currency_symbol; const pos = company.symbol_position;
  return (
    <TemplatedPdf
      variant={variant} company={company} client={client}
      doc={toDocInvoice(inv)} items={toPdfItems(items)}
      sym={sym} pos={pos}
      pageSize={pageSize} orientation={orientation}
      extra={payments.length ? <PaymentsBlock payments={payments} sym={sym} pos={pos} /> : undefined}
    />
  );
}

export function QuotePdf({ quote, items, company, client, pageSize, orientation }: {
  quote: Quote; items: QuoteItem[]; company: Company; client: Client;
  pageSize?: PdfPageSize; orientation?: PdfOrientation;
}) {
  const variant = resolveTemplate(quote.pdf_template ?? company.pdf_template);
  const sym = company.currency_symbol; const pos = company.symbol_position;
  return (
    <TemplatedPdf
      variant={variant} company={company} client={client}
      doc={toDocQuote(quote)} items={toPdfItems(items)}
      sym={sym} pos={pos}
      pageSize={pageSize} orientation={orientation}
    />
  );
}
