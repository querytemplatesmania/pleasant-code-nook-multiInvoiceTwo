import { Document, Page, Text, View, StyleSheet, Image, Font } from "@react-pdf/renderer";
import type { Company, Client, Invoice, InvoiceItem, Payment, Quote, QuoteItem, PdfTemplateId } from "@/lib/db";
import { parseDocImages } from "@/lib/doc-images";
import { resolveNotes, resolveTerms, resolveDelivery } from "@/lib/defaults";
import { ADDITIONAL_NOTE_TOKENS } from "@/features/additional-note/layout";

/**
 * Register Unicode-capable fonts under the same names the templates already
 * use ("Helvetica" / "Times-Roman"), so accented characters (á, ç, é, ü…),
 * currency symbols beyond $, and extended Latin all render as real glyphs
 * instead of the built-in AFM tofu boxes. Uses Google Fonts' Noto family,
 * which is licensed OFL and covers the full Latin-Extended range.
 */
const NOTO_SANS = "https://fonts.gstatic.com/s/notosans/v27/o-0IIpQlx3QUlC5A4PNr5TRA.ttf";
const NOTO_SANS_BOLD = "https://fonts.gstatic.com/s/notosans/v27/o-0NIpQlx3QUlC5A4PNjXhFVadyBx2pqPIif.ttf";
const NOTO_SERIF = "https://fonts.gstatic.com/s/notoserif/v21/ga6Iaw1J5X9T9RW6j9bNfFcWaA.ttf";
const NOTO_SERIF_BOLD = "https://fonts.gstatic.com/s/notoserif/v21/ga6Law1J5X9T9RW6j9bNdOwzTBGGL60.ttf";

let __fontsRegistered = false;
function registerPdfFonts() {
  if (__fontsRegistered) return;
  __fontsRegistered = true;
  try {
    Font.register({
      family: "Helvetica",
      fonts: [
        { src: NOTO_SANS },
        { src: NOTO_SANS_BOLD, fontWeight: 700 },
      ],
    });
    Font.register({
      family: "Times-Roman",
      fonts: [
        { src: NOTO_SERIF },
        { src: NOTO_SERIF_BOLD, fontWeight: 700 },
      ],
    });
    // Avoid hyphenation splitting inside words (esp. long names / URLs).
    Font.registerHyphenationCallback((word) => [word]);
  } catch {
    // If registration fails (e.g. offline), fall back silently to built-ins.
  }
}
registerPdfFonts();


/**
 * Shared PDF layout used by all 10 templates. Templates supply a `variant`
 * config that toggles accent color / header style / table style — the layout
 * itself uses a fixed header/footer with a generous paddingTop/paddingBottom,
 * and wrap={false} on every row, so content can never overlap the header,
 * footer, or page break. Long text auto-flows to the next page.
 */

export type TemplateVariant = {
  id: PdfTemplateId;
  label: string;
  accent: string;
  header: "split" | "banner" | "left-sidebar" | "right-sidebar" | "stacked" | "boxed" | "serif";
  table: "clean" | "grid" | "striped" | "minimal";
  font: "Helvetica" | "Times-Roman";
  compact?: boolean;
};

export type DocKind = "invoice" | "quote";

export type PdfDoc = {
  kind: DocKind;
  number: string;
  date: string;
  dueLabel: string;
  dueDate?: string | null;
  quote_ref?: string | null;
  subject?: string | null;
  contact_person?: string | null;
  project_location?: string | null;
  subtotal: number;
  discount: number;
  total: number;
  paid_amount?: number;
  balance_due?: number;
  notes?: string | null;
  terms?: string | null;
  delivery?: string | null;
  additional_note?: string | null;
  show_bank: boolean;
  show_terms: boolean;
  show_delivery: boolean;
  show_signature: boolean;
  show_seal: boolean;
  show_status_stamp?: boolean;
  status?: string | null;
  images?: string[] | null;
};

export type PdfItem = {
  id: string;
  item_name: string;
  description: string | null;
  quantity: number;

  unit_price: number;
  discount: number;
  amount: number;
  notes: string | null;
  show_notes: boolean;
};

export function money(n: number | string, sym = "$", pos: "before" | "after" = "before") {
  const v = Number(n || 0).toFixed(2);
  return pos === "before" ? `${sym}${v}` : `${v}${sym}`;
}

/**
 * Approximate horizontal advance per character at 1pt for the fonts we ship.
 * `bold` is a bit wider; `Times-Roman` is a touch narrower than Helvetica.
 * Values are empirical averages good enough to predict wrapped-line count.
 */
function charWidthFactor(font: "Helvetica" | "Times-Roman", bold: boolean) {
  const base = font === "Times-Roman" ? 0.48 : 0.5;
  return bold ? base + 0.05 : base;
}

/**
 * Auto-fit long Subject / Contact Person text into the header area.
 * Shrinks fontSize (with matched lineHeight) until the text fits into
 * `maxLines` at width `maxWidth` (in PDF points), bounded by `minFontSize`.
 * Returns a style object safe to spread onto a react-pdf <Text>.
 */
type FitResult = { fontSize: number; lineHeight: number };

/**
 * Module-level memo for fitText — identical inputs give identical outputs,
 * and the same Subject / Contact strings recompute on every preview keystroke
 * (totals, toggles, template swaps). Cache keyed by every input; bounded so a
 * long-lived tab can't grow unbounded. Cheap since values are tiny objects.
 */
const FIT_CACHE = new Map<string, FitResult>();
const FIT_CACHE_MAX = 512;

function fitCacheKey(
  text: string,
  maxWidth: number,
  maxLines: number,
  baseFontSize: number,
  minFontSize: number,
  font: string,
  bold: boolean,
) {
  return `${font}|${bold ? 1 : 0}|${baseFontSize}|${minFontSize}|${maxLines}|${maxWidth}|${text.length}|${text}`;
}

export function fitText(opts: {
  text: string;
  maxWidth: number;
  maxLines?: number;
  baseFontSize: number;
  minFontSize?: number;
  font?: "Helvetica" | "Times-Roman";
  bold?: boolean;
}): FitResult {
  const {
    text,
    maxWidth,
    maxLines = 2,
    baseFontSize,
    minFontSize = 7,
    font = "Helvetica",
    bold = false,
  } = opts;
  const len = (text ?? "").length;
  if (!len) return { fontSize: baseFontSize, lineHeight: 1.25 };

  const key = fitCacheKey(text, maxWidth, maxLines, baseFontSize, minFontSize, font, bold);
  const hit = FIT_CACHE.get(key);
  if (hit) {
    // LRU-ish: refresh recency by re-inserting.
    FIT_CACHE.delete(key);
    FIT_CACHE.set(key, hit);
    return hit;
  }

  const factor = charWidthFactor(font, bold);
  let size = baseFontSize;
  while (size > minFontSize) {
    const perLine = Math.max(1, Math.floor(maxWidth / (size * factor)));
    const lines = Math.ceil(len / perLine);
    if (lines <= maxLines) break;
    size = Math.max(minFontSize, size - 0.5);
  }
  const shrunk = baseFontSize - size;
  const lineHeight = shrunk > 0 ? 1.15 : 1.25;
  const result: FitResult = { fontSize: Number(size.toFixed(2)), lineHeight };

  if (FIT_CACHE.size >= FIT_CACHE_MAX) {
    // Evict the oldest entry (Map preserves insertion order).
    const firstKey = FIT_CACHE.keys().next().value;
    if (firstKey !== undefined) FIT_CACHE.delete(firstKey);
  }
  FIT_CACHE.set(key, result);
  return result;
}


function makeStyles(v: TemplateVariant) {
  const isSidebar = v.header === "left-sidebar" || v.header === "right-sidebar";
  const isBanner = v.header === "banner";
  return StyleSheet.create({
    page: {
      paddingTop: isBanner ? 140 : 120,
      paddingBottom: 48,
      paddingLeft: isSidebar ? 200 : 40,
      paddingRight: isSidebar && v.header === "right-sidebar" ? 200 : isSidebar ? 40 : 40,
      fontSize: v.compact ? 9 : 10,
      fontFamily: v.font,
      color: "#1f2937",
    },
    header: {
      position: "absolute",
      top: 20,
      left: isSidebar && v.header === "left-sidebar" ? 200 : 40,
      right: isSidebar && v.header === "right-sidebar" ? 200 : 40,
      maxHeight: (isBanner ? 140 : 120) - 24,
      overflow: "hidden",
    },
    sidebar: {
      position: "absolute",
      top: 0,
      bottom: 0,
      width: 180,
      left: v.header === "left-sidebar" ? 20 : undefined,
      right: v.header === "right-sidebar" ? 20 : undefined,
      backgroundColor: v.accent + "10",
      padding: 16,
      borderRadius: 6,
    },
    banner: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      height: 80,
      backgroundColor: v.accent,
    },
    bannerText: { color: "#ffffff" },
    headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
    companyBlock: { flexDirection: "row", gap: 10, alignItems: "center", flex: 1, paddingRight: 8 },
    logo: { width: 56, height: 56, objectFit: "contain" },
    companyName: { fontSize: v.header === "stacked" ? 16 : 14, fontWeight: 700 },
    small: { fontSize: 9, color: "#4b5563" },
    invBlock: { alignItems: "flex-end", flexShrink: 0, maxWidth: 200 },
    docTitle: { fontSize: v.header === "boxed" ? 18 : 22, fontWeight: 700, color: v.header === "banner" ? "#ffffff" : v.accent, letterSpacing: v.header === "serif" ? 2 : 0 },
    clientBlock: {
      marginTop: 10,
      borderTopWidth: v.table === "minimal" ? 0 : 1,
      borderTopColor: "#e5e7eb",
      borderTopStyle: "solid",
      paddingTop: 8,
      flexDirection: "row",
      justifyContent: "space-between",
    },
    subject: { marginTop: 6, fontSize: 11, fontWeight: 700, color: v.accent },
    table: {
      marginTop: 10,
      borderTopWidth: 1,
      borderTopColor: v.table === "grid" ? v.accent : "#d1d5db",
      borderTopStyle: "solid",
      borderBottomWidth: 1,
      borderBottomColor: "#d1d5db",
      borderBottomStyle: "solid",
    },
    th: {
      flexDirection: "row",
      backgroundColor: v.table === "minimal" ? "transparent" : (v.table === "grid" ? v.accent : "#f3f4f6"),
      color: v.table === "grid" ? "#ffffff" : "#111827",
      paddingVertical: 5,
      paddingHorizontal: 4,
      fontSize: 9,
      fontWeight: 700,
    },
    tr: {
      flexDirection: "row",
      paddingVertical: 5,
      paddingHorizontal: 4,
      borderTopWidth: 0.5,
      borderTopColor: "#f3f4f6",
      borderTopStyle: "solid",
    },
    trAlt: { backgroundColor: v.table === "striped" ? "#f9fafb" : "transparent" },
    c1: { flex: 3, paddingRight: 6 }, c2: { flex: 0.8, textAlign: "center", marginLeft: 3, marginRight: 3 }, c3: { flex: 1.2, textAlign: "right", marginLeft: 3, marginRight: 3 }, c4: { flex: 1.2, textAlign: "right", marginLeft: 6, marginRight: 8 }, c5: { flex: 1.4, textAlign: "right", marginLeft: 8 },
    note: { paddingHorizontal: 6, paddingVertical: 3, fontSize: 8, color: "#6b7280", fontStyle: "italic", backgroundColor: "#f9fafb" },
    totals: { marginTop: 16, width: "100%" },
    totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
    grand: {
      borderTopWidth: 1.5,
      borderTopColor: v.accent,
      borderTopStyle: "solid",
      paddingTop: 4,
      marginTop: 2,
      fontSize: 12,
      fontWeight: 700,
      color: v.accent,
    },
    footer: {
      position: "absolute",
      bottom: 34,
      left: 40,
      right: 40,
      borderTopWidth: 1,
      borderTopColor: "#e5e7eb",
      borderTopStyle: "solid",
      paddingTop: 6,
    },
    footRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", gap: 10 },
    sig: { alignItems: "center", width: 120, minHeight: 70, justifyContent: "flex-end" },
   sigImg: { height: 40, maxWidth: 140, objectFit: "contain" },
   sealBox: { alignItems: "center", width: 90, height: 70, justifyContent: "flex-end" },
   sealImg: { width: 60, height: 60, objectFit: "contain" },
   acceptedBox: { alignItems: "center", width: 160, minHeight: 70, justifyContent: "flex-end", paddingTop: 40 },
   acceptedLine: { width: "100%", borderTopWidth: 1, borderTopColor: v.accent, borderTopStyle: "solid", marginBottom: 4 },
    pageNum: { position: "absolute", bottom: -22, left: 0, right: 0, textAlign: "center", fontSize: 9, color: "#6b7280", fontWeight: 700 },
    accentBar: { height: 3, backgroundColor: v.accent, marginTop: 4, marginBottom: 4 },
    box: {
      borderWidth: 1,
      borderColor: v.accent,
      borderStyle: "solid",
      padding: 10,
      borderRadius: 4,
    },
  });
}

function Header({ company, client, doc, variant, styles }: {
  company: Company; client: Client; doc: PdfDoc; variant: TemplateVariant;
  styles: ReturnType<typeof makeStyles>;
}) {
  const isSidebar = variant.header === "left-sidebar" || variant.header === "right-sidebar";
  const isBanner = variant.header === "banner";
  return (
    <>
      {isBanner ? <View style={styles.banner} fixed /> : null}
      {isSidebar ? (
        <View style={styles.sidebar} fixed>
          {company.logo_url ? <Image src={company.logo_url} style={{ width: 80, height: 80, objectFit: "contain", marginBottom: 10 }} /> : null}
          <Text style={{ fontSize: 13, fontWeight: 700, color: variant.accent }}>{company.company_name}</Text>
          {company.address ? <Text style={[styles.small, { marginTop: 4 }]}>{company.address}</Text> : null}
          {company.phone ? <Text style={styles.small}>Tel: {company.phone}</Text> : null}
          {company.email ? <Text style={styles.small}>{company.email}</Text> : null}
          
          <View style={{ height: 1, backgroundColor: variant.accent + "40", marginVertical: 10 }} />
          <Text style={{ fontWeight: 700, fontSize: 10 }}>Bill To</Text>
          <Text style={{ marginTop: 2 }}>{client.client_name}</Text>
          {(() => {
            const c = doc.contact_person ?? client.contact_person;
            if (!c) return null;
            const fit = fitText({ text: c, maxWidth: 120, maxLines: 2, baseFontSize: 9, minFontSize: 7, font: variant.font });
            return (
              <Text style={[styles.small, fit, { marginTop: 2 }]}>
                <Text style={{ fontWeight: 700, color: variant.accent }}>Contact Person: </Text>
                {c}
              </Text>
            );
          })()}

          {client.address ? <Text style={styles.small}>{client.address}</Text> : null}
          {client.phone ? <Text style={styles.small}>{client.phone}</Text> : null}
          {client.email ? <Text style={styles.small}>{client.email}</Text> : null}
        </View>
      ) : null}
      <View style={styles.header} fixed>
        {variant.header === "stacked" ? (
          <View>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={styles.docTitle}>{doc.kind === "invoice" ? "INVOICE" : "QUOTATION"}</Text>
              {company.logo_url ? <Image src={company.logo_url} style={styles.logo} /> : null}
            </View>
            <View style={styles.accentBar} />
            <Text style={styles.companyName}>{company.company_name}</Text>
            {company.address ? <Text style={styles.small}>{company.address}</Text> : null}
            {doc.quote_ref ? <Text style={[styles.small, { marginTop: 2 }]}>Ref: {doc.quote_ref}</Text> : null}
          </View>
        ) : variant.header === "boxed" ? (
          <View style={[styles.box]}>
            <View style={styles.headerRow}>
              <View style={styles.companyBlock}>
                {company.logo_url ? <Image src={company.logo_url} style={styles.logo} /> : null}
                <View>
                  <Text style={styles.companyName}>{company.company_name}</Text>
                  {company.address ? <Text style={styles.small}>{company.address}</Text> : null}
                  {company.phone ? <Text style={styles.small}>Tel: {company.phone}</Text> : null}
                </View>
              </View>
              <View style={styles.invBlock}>
                <Text style={styles.docTitle}>{doc.kind === "invoice" ? "INVOICE" : "QUOTATION"}</Text>
                <Text style={styles.small}>#{doc.number}</Text>
                <Text style={styles.small}>Date: {doc.date}</Text>
                {doc.dueDate ? <Text style={styles.small}>{doc.dueLabel}: {doc.dueDate}</Text> : null}
                {doc.quote_ref ? <Text style={styles.small}>Ref: {doc.quote_ref}</Text> : null}
              </View>
            </View>
          </View>
        ) : !isSidebar ? (
          <View style={styles.headerRow}>
            <View style={styles.companyBlock}>
              {company.logo_url ? <Image src={company.logo_url} style={styles.logo} /> : null}
              <View>
                <Text style={[styles.companyName, isBanner ? styles.bannerText : {}]}>{company.company_name}</Text>
                {company.address ? <Text style={[styles.small, isBanner ? styles.bannerText : {}]}>{company.address}</Text> : null}
                {company.phone ? <Text style={[styles.small, isBanner ? styles.bannerText : {}]}>Tel: {company.phone}</Text> : null}
                {company.email ? <Text style={[styles.small, isBanner ? styles.bannerText : {}]}>{company.email}</Text> : null}

              </View>
            </View>
            <View style={styles.invBlock}>
              <Text style={styles.docTitle}>{doc.kind === "invoice" ? "INVOICE" : "QUOTATION"}</Text>
              <Text style={[styles.small, isBanner ? styles.bannerText : {}]}>#{doc.number}</Text>
              <Text style={[styles.small, isBanner ? styles.bannerText : {}]}>Date: {doc.date}</Text>
              {doc.dueDate ? <Text style={[styles.small, isBanner ? styles.bannerText : {}]}>{doc.dueLabel}: {doc.dueDate}</Text> : null}
              {doc.quote_ref ? <Text style={[styles.small, isBanner ? styles.bannerText : {}]}>Ref: {doc.quote_ref}</Text> : null}
            </View>
          </View>
        ) : (
          <View style={styles.headerRow}>
            <View style={styles.companyBlock}>
              {company.logo_url ? <Image src={company.logo_url} style={styles.logo} /> : null}
              <View>
                <Text style={styles.companyName}>{company.company_name}</Text>
                {company.address ? <Text style={styles.small}>{company.address}</Text> : null}
              </View>
            </View>
            <View style={styles.invBlock}>
              <Text style={styles.docTitle}>{doc.kind === "invoice" ? "INVOICE" : "QUOTATION"}</Text>
              <Text style={styles.small}>#{doc.number}</Text>
              <Text style={styles.small}>Date: {doc.date}</Text>
              {doc.dueDate ? <Text style={styles.small}>{doc.dueLabel}: {doc.dueDate}</Text> : null}
              {doc.quote_ref ? <Text style={styles.small}>Ref: {doc.quote_ref}</Text> : null}
            </View>
          </View>
        )}

      </View>
    </>
  );
}

function BillToSubject({ company: _c, client, doc, variant, styles }: {
  company: Company; client: Client; doc: PdfDoc; variant: TemplateVariant;
  styles: ReturnType<typeof makeStyles>;
}) {
  const isSidebar = variant.header === "left-sidebar" || variant.header === "right-sidebar";
  const contact = doc.contact_person ?? client.contact_person ?? null;
  // Widths (points) match the actual body columns used below.
  const bodyW = isSidebar ? 355 : 515;
  const halfW = (bodyW - 24) / 2; // two columns with 12pt padding each side
  if (isSidebar) {
    const subjectFit = fitText({
      text: doc.subject ?? "",
      maxWidth: bodyW,
      maxLines: 3,
      baseFontSize: 11,
      minFontSize: 8,
      font: variant.font,
      bold: true,
    });
    return doc.subject ? (
      <View style={{ marginTop: 4 }}>
        <Text style={{ fontWeight: 700, fontSize: 10 }}>Subject</Text>
        <Text style={[styles.subject, subjectFit]}>{doc.subject}</Text>
      </View>
    ) : null;
  }
  const attnFit = contact
    ? fitText({
        text: contact,
        maxWidth: halfW,
        maxLines: 2,
        baseFontSize: 9,
        minFontSize: 7,
        font: variant.font,
      })
    : null;
  const subjectFit = doc.subject
    ? fitText({
        text: doc.subject,
        maxWidth: halfW,
        maxLines: 3,
        baseFontSize: 11,
        minFontSize: 8,
        font: variant.font,
        bold: true,
      })
    : null;
  // Estimate the block's rendered height so we can reserve enough room via
  // `minPresenceAhead`. If the current page doesn't have this much space left,
  // react-pdf pushes the entire block to the next page instead of splitting
  // Bill-To or Subject across a page break. `wrap={false}` is the hard guard;
  // `minPresenceAhead` is the soft one that avoids stranding at page bottom.
  const billToLines =
    2 + // "Bill To" label + client_name
    (contact ? 1 : 0) +
    (client.address ? 1 : 0) +
    (client.phone ? 1 : 0) +
    (client.email ? 1 : 0);
  const billToHeight = billToLines * 12;
  const subjectHeight = doc.subject && subjectFit
    ? 14 + Math.ceil((doc.subject.length * subjectFit.fontSize * 0.55) / (isSidebar ? bodyW : halfW)) * subjectFit.fontSize * subjectFit.lineHeight
    : 0;
  const reserve = Math.max(billToHeight, subjectHeight) + 20;
  return (
    <View
      style={styles.clientBlock}
      wrap={false}
      minPresenceAhead={reserve}
    >
      <View style={{ flex: 1, paddingRight: 12 }} wrap={false}>
        <Text style={{ fontWeight: 700 }}>Bill To</Text>
        <Text>{client.client_name}</Text>
        {contact && attnFit ? (
          <Text style={[styles.small, attnFit, { marginTop: 2 }]}>
            <Text style={{ fontWeight: 700, color: variant.accent }}>Contact Person: </Text>
            {contact}
          </Text>
        ) : null}

        {client.address ? <Text style={styles.small}>{client.address}</Text> : null}
        {client.phone ? <Text style={styles.small}>{client.phone}</Text> : null}
        {client.email ? <Text style={styles.small}>{client.email}</Text> : null}
      </View>
      {doc.subject && subjectFit ? (
        <View
          style={{ flex: 1, paddingLeft: 12, borderLeftWidth: 0.5, borderLeftColor: "#e5e7eb", borderLeftStyle: "solid" }}
          wrap={false}
        >
          <Text style={{ fontWeight: 700 }}>Subject</Text>
          <Text style={[styles.subject, subjectFit]}>{doc.subject}</Text>
        </View>
      ) : null}
    </View>
  );
}



function ItemsTable({ items, sym, pos, styles }: {
  items: PdfItem[]; sym: string; pos: "before" | "after"; styles: ReturnType<typeof makeStyles>;
}) {
  return (
    <View style={styles.table}>
      {/* Table column header — `fixed` makes react-pdf re-render it at the
          top of every page the table spans, so a table that overflows keeps
          its column labels aligned above the rows on the next page. */}
      <View style={styles.th} fixed>
        <Text style={styles.c1}>Description</Text>
        <Text style={styles.c2}>Qty</Text>
        <Text style={styles.c3}>Rate</Text>
        <Text style={styles.c4}>Discount</Text>
        <Text style={styles.c5}>Amount</Text>
      </View>
      {items.map((it, i) => {
        // Estimate the row's rendered height so tall notes stay glued to the
        // parent row and don't get orphaned across a page break.
        const noteLen = it.show_notes && it.notes ? it.notes.length : 0;
        const noteHeight = noteLen ? 8 + Math.ceil(noteLen / 90) * 10 : 0;
        const rowHeight = 16 + noteHeight;
        const disc = Number(it.discount || 0);
        return (
          <View key={it.id} wrap={false} minPresenceAhead={rowHeight}>
            <View style={[styles.tr, i % 2 === 1 ? styles.trAlt : {}]}>
              <Text style={styles.c1}>{it.item_name}{it.description ? ` — ${it.description}` : ""}</Text>
              <Text style={styles.c2}>{Number(it.quantity)}</Text>
              <Text style={styles.c3}>{money(it.unit_price, sym, pos)}</Text>
              <Text style={styles.c4}>{disc > 0 ? money(disc, sym, pos) : "—"}</Text>
              <Text style={styles.c5}>{money(it.amount, sym, pos)}</Text>
            </View>
            {it.show_notes && it.notes ? <Text style={styles.note}>{it.notes}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

function Totals({ doc, sym, pos, styles }: { doc: PdfDoc; sym: string; pos: "before" | "after"; styles: ReturnType<typeof makeStyles> }) {
  // Reserve = actual row count × line height + grand-total row + top margin +
  // a small buffer so the block never touches the last item row or the footer.
  const rows =
    1 + // Subtotal
    (doc.discount ? 1 : 0) +
    (typeof doc.paid_amount === "number" && doc.paid_amount > 0 ? 2 : 0);
  const reserve = 16 /* marginTop */ + rows * 14 + 24 /* grand-total row */ + 12 /* buffer above footer */;
  return (
    <View style={styles.totals} wrap={false} minPresenceAhead={reserve}>
      <View style={styles.totalRow}><Text>Subtotal</Text><Text>{money(doc.subtotal, sym, pos)}</Text></View>
      {doc.discount ? <View style={styles.totalRow}><Text>Discount</Text><Text>-{money(doc.discount, sym, pos)}</Text></View> : null}
      <View style={[styles.totalRow, styles.grand]}><Text>Total</Text><Text>{money(doc.total, sym, pos)}</Text></View>
      {typeof doc.paid_amount === "number" && doc.paid_amount > 0 ? (
        <>
          <View style={styles.totalRow}><Text>Paid</Text><Text>{money(doc.paid_amount, sym, pos)}</Text></View>
          <View style={[styles.totalRow, { fontWeight: 700 }]}><Text>Balance due</Text><Text>{money(doc.balance_due ?? 0, sym, pos)}</Text></View>
        </>
      ) : null}
    </View>
  );
}

/**
 * FooterDetails is IN-FLOW content, rendered after Totals and before the
 * fixed page-number bar. It shows Bank / Terms / Delivery / Signature /
 * Company seal horizontally, with each column gated by its show_* flag.
 *
 * Rendering in-flow (instead of inside a fixed footer) means tall bank
 * details or long terms can never grow upward into the items table or
 * Additional Note block — they simply push down or wrap to the next page.
 */
function FooterDetails({ company, doc, styles, variant }: { company: Company; doc: PdfDoc; styles: ReturnType<typeof makeStyles>; variant: TemplateVariant }) {
  const showBank = doc.show_bank;
  const showTerms = doc.show_terms;
  const showDelivery = doc.show_delivery;
  const bank = showBank ? resolveNotes(doc.notes, company.bank_details) : null;
  const terms = showTerms ? resolveTerms(doc.terms, company.terms_conditions) : null;
  const delivery = showDelivery ? resolveDelivery(doc.delivery, company.delivery_details) : null;
  const textCols = [
    bank ? { title: "Bank details", body: bank } : null,
    terms ? { title: "Terms & conditions", body: terms } : null,
    delivery ? { title: "Delivery", body: delivery } : null,
  ].filter(Boolean) as { title: string; body: string }[];
  if (textCols.length === 0) return null;
  return (
    <View
      style={{
        marginTop: 16,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: "#e5e7eb",
        borderTopStyle: "solid",
      }}
      wrap
    >
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "flex-start",
          gap: 12,
        }}
      >
        {textCols.map((c) => (
          <View key={c.title} style={{ flexGrow: 1, flexBasis: 100, minWidth: 100 }}>
            <Text style={{ fontWeight: 700 }}>{c.title}</Text>
            <Text style={styles.small}>{c.body}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * SignatureRow renders Authorised signatory / Accepted By / Company Seal.
 * It is placed after a flex-grow spacer so, on the last page, it sits at
 * the bottom of the available space. If earlier content fills the page,
 * it flows naturally to the next page (wrap={false} keeps it intact).
 */
function SignatureRow({ company, doc, styles }: { company: Company; doc: PdfDoc; styles: ReturnType<typeof makeStyles> }) {
  const showSig = doc.show_signature && company.signature_url;
  const showSeal = doc.show_seal && company.seal_url;
  return (
    <View
      style={{
        marginTop: 20,
        paddingTop: 8,
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "flex-end",
        gap: 24,
      }}
      wrap={false}
    >
      {showSig ? (
        <View style={styles.sig} wrap={false}>
          <Image src={company.signature_url!} style={styles.sigImg} />
          <Text style={styles.small} wrap={false}>Authorised signatory</Text>
        </View>
      ) : null}
      <View style={styles.acceptedBox} wrap={false}>
        <View style={styles.acceptedLine} />
        <Text style={styles.small} wrap={false}>Accepted By</Text>
      </View>
      {showSeal ? (
        <View style={styles.sealBox} wrap={false}>
          <Image src={company.seal_url!} style={styles.sealImg} />
          <Text style={styles.small} wrap={false}>Company Seal</Text>
        </View>
      ) : null}
    </View>
  );
}


/**
 * FooterBar is the tiny fixed strip pinned to the bottom of every page —
 * just the page number. Bank/terms/delivery/signature/seal used to live
 * here but were promoted to in-flow FooterDetails because a fixed block
 * could grow upward past the reserved padding and overlap the items,
 * Totals, or Additional Note (as reported by users on tall bank details).
 */
function FooterBar() {
  return (
    <View
      fixed
      style={{
        position: "absolute",
        bottom: 20,
        left: 40,
        right: 40,
        textAlign: "center",
      }}
    >
      <Text style={{ fontSize: 9, color: "#6b7280", fontWeight: 700 }} render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} fixed />
    </View>
  );
}


/**
 * Diagonal stamp badge (PAID / PAYMENT DUE / SENT / PARTIAL / ACCEPTED / …)
 * Rendered once per document, absolutely positioned so it overlays the header
 * area on page 1 of every template. Uses a double-border rectangle rotated
 * -14deg for a standard rubber-stamp look — react-pdf can't render true SVG
 * circular strokes reliably, but this reads the same way at a glance.
 */
// Exhaustive status → stamp lookup. Keys are lowercased so DB values map 1:1
// regardless of casing. Kept as explicit records (not `if` chains) so a new
// status never silently falls through to the wrong stamp — anything not
// listed here renders no stamp at all.
const INVOICE_STAMPS: Record<string, { label: string; color: string } | null> = {
  draft:     null,
  sent:      { label: "SENT",        color: "#2563eb" },
  partial:   { label: "PARTIAL",     color: "#d97706" },
  paid:      { label: "PAID",        color: "#059669" },
  overdue:   { label: "PAYMENT DUE", color: "#dc2626" },
  cancelled: { label: "CANCELLED",   color: "#6b7280" },
};
const QUOTE_STAMPS: Record<string, { label: string; color: string } | null> = {
  draft:    null,
  sent:     { label: "SENT",     color: "#2563eb" },
  accepted: { label: "ACCEPTED", color: "#059669" },
  rejected: { label: "REJECTED", color: "#dc2626" },
  expired:  { label: "EXPIRED",  color: "#6b7280" },
};

function statusStamp(doc: PdfDoc): { label: string; color: string } | null {
  const key = (doc.status ?? "").trim().toLowerCase();
  if (!key) return null;
  const table = doc.kind === "invoice" ? INVOICE_STAMPS : QUOTE_STAMPS;
  // Only return a stamp when the key is explicitly registered. Unknown
  // statuses render nothing rather than defaulting to the wrong seal.
  return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : null;
}


function StatusStamp({ doc, variant }: { doc: PdfDoc; variant: TemplateVariant }) {
  if (doc.show_status_stamp === false) return null;
  const stamp = statusStamp(doc);
  if (!stamp) return null;
  // Standard fixed size across every template so the seal reads the same
  // everywhere. Position is centered in the main content column and shifted
  // to the right — sidebar templates reserve 200pt on that side, so we
  // offset accordingly to avoid overlapping the sidebar band.
  const WIDTH = 170;
  const rightOffset =
    variant.header === "right-sidebar" ? 210 :
    variant.header === "left-sidebar"  ? 50  :
    50;
  return (
    <View
      fixed
      style={{
        position: "absolute",
        top: 320,
        right: rightOffset,
        width: WIDTH,
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderWidth: 3,
        borderColor: stamp.color,
        borderStyle: "solid",
        borderRadius: 6,
        opacity: 0.85,
        transform: "rotate(-14deg)",
        alignItems: "center",
      }}
      wrap={false}
    >
      <View
        style={{
          borderWidth: 1,
          borderColor: stamp.color,
          borderStyle: "solid",
          paddingVertical: 4,
          paddingHorizontal: 10,
          width: "100%",
          alignItems: "center",
        }}
      >
        <Text style={{ fontSize: 22, fontWeight: 700, color: stamp.color, letterSpacing: 2 }}>
          {stamp.label}
        </Text>
      </View>
    </View>
  );
}


/**
 * Supported page geometries. Sticking to the two dominant business sizes
 * keeps padding math simple; `orientation` swaps width/height at render
 * time so the shared paddingTop/paddingBottom (and the flex-grow spacer
 * that pins the signature row) behave identically on any variant.
 */
export type PdfPageSize = "A4" | "LETTER";
export type PdfOrientation = "portrait" | "landscape";
export const PDF_PAGE_SIZES: { id: PdfPageSize; label: string }[] = [
  { id: "A4",     label: "A4 (210 × 297 mm)" },
  { id: "LETTER", label: "US Letter (8.5 × 11 in)" },
];
export const PDF_ORIENTATIONS: { id: PdfOrientation; label: string }[] = [
  { id: "portrait",  label: "Portrait" },
  { id: "landscape", label: "Landscape" },
];

export function TemplatedPdf({
  variant, company, client, doc, items, sym, pos, extra,
  pageSize = "A4", orientation = "portrait",
}: {
  variant: TemplateVariant; company: Company; client: Client; doc: PdfDoc; items: PdfItem[];
  sym: string; pos: "before" | "after"; extra?: React.ReactNode;
  pageSize?: PdfPageSize; orientation?: PdfOrientation;
}) {
  const styles = makeStyles(variant);
  return (
    <Document>
      <Page size={pageSize} orientation={orientation} style={styles.page}>

        <Header company={company} client={client} doc={doc} variant={variant} styles={styles} />
        <BillToSubject company={company} client={client} doc={doc} variant={variant} styles={styles} />
        {doc.project_location ? (
          <View
            style={{
              marginTop: 10,
              flexDirection: "row",
              alignItems: "stretch",
              borderWidth: 0.5,
              borderColor: variant.accent + "55",
              borderStyle: "solid",
              borderRadius: 3,
              backgroundColor: variant.accent + "0D",
              overflow: "hidden",
              width: "100%",
            }}
            wrap={false}
          >
            <View
              style={{
                backgroundColor: variant.accent,
                paddingHorizontal: 8,
                paddingVertical: 5,
                justifyContent: "center",
                flexShrink: 0,
                maxWidth: 110,
              }}
            >
              <Text style={{ fontSize: 8, fontWeight: 700, color: "#ffffff", letterSpacing: 0.8 }}>
                PROJECT LOCATION
              </Text>
            </View>
            <View
              style={{
                flex: 1,
                minWidth: 0,
                paddingHorizontal: 10,
                paddingVertical: 5,
                justifyContent: "center",
              }}
            >
              <Text
                hyphenationCallback={(word) =>
                  word.length > 24
                    ? word.match(/.{1,24}/g) ?? [word]
                    : [word]
                }
                style={{ fontSize: 10, color: "#111827", lineHeight: 1.35 }}
              >
                {doc.project_location}
              </Text>
            </View>
          </View>
        ) : null}



        <ItemsTable items={items} sym={sym} pos={pos} styles={styles} />
        {doc.additional_note && doc.additional_note.trim() ? (
          <View
            style={{
              marginTop: ADDITIONAL_NOTE_TOKENS.gap,
              marginBottom: ADDITIONAL_NOTE_TOKENS.gap,
              padding: ADDITIONAL_NOTE_TOKENS.padding,
              borderWidth: ADDITIONAL_NOTE_TOKENS.borderWidth,
              borderColor: variant.accent + "55",
              borderStyle: "solid",
              borderRadius: ADDITIONAL_NOTE_TOKENS.radius,
              backgroundColor: variant.accent + "0D",
            }}
            wrap
          >
            <Text style={{ fontSize: ADDITIONAL_NOTE_TOKENS.labelFontSize, fontWeight: 700, color: variant.accent, marginBottom: ADDITIONAL_NOTE_TOKENS.titleGap }}>
              ADDITIONAL NOTE
            </Text>
            <Text
              hyphenationCallback={(word) => (word.length > 24 ? (word.match(/.{1,24}/g) ?? [word]) : [word])}
              style={{ fontSize: ADDITIONAL_NOTE_TOKENS.bodyFontSize, color: "#111827", lineHeight: ADDITIONAL_NOTE_TOKENS.lineHeight }}
            >
              {doc.additional_note}
            </Text>
          </View>
        ) : null}
        <Totals doc={doc} sym={sym} pos={pos} styles={styles} />
        {extra}
        <FooterDetails company={company} doc={doc} styles={styles} variant={variant} />
        {/* Spacer pushes SignatureRow to the bottom of the last page if space remains */}
        <View style={{ flexGrow: 1 }} />
        <SignatureRow company={company} doc={doc} styles={styles} />
        <StatusStamp doc={doc} variant={variant} />
        <AttachmentImages images={doc.images} variant={variant} />
        <FooterBar />
      </Page>
    </Document>
  );
}

/**
 * Optional attachments: every uploaded image is rendered full content-width,
 * one after another, starting on a fresh page after the signature block so it
 * can never collide with the document body.
 */
function AttachmentImages({ images, variant }: { images?: string[] | null; variant: TemplateVariant }) {
  const list = parseDocImages(images);
  if (!list.length) return null;
  return (
    <View break>
      <Text style={{ fontSize: 10, fontWeight: 700, color: variant.accent, marginBottom: 8, letterSpacing: 0.8 }}>
        ATTACHED IMAGES
      </Text>
      {list.map((img, i) => (
        <View key={`${img.url}-${i}`} style={{ marginBottom: 12 }} wrap={false}>
          {img.caption ? (
            <Text style={{ fontSize: 14, fontWeight: 700, color: "#111827", marginBottom: 4 }}>{img.caption}</Text>
          ) : null}
          <Image src={img.url} style={{ width: "100%", objectFit: "contain" }} />
        </View>
      ))}
    </View>
  );
}

export const TEMPLATES: Record<PdfTemplateId, TemplateVariant> = {
  "classic":       { id: "classic",       label: "Classic",        accent: "#111827", header: "split",         table: "clean",   font: "Helvetica" },
  "modern-slim":   { id: "modern-slim",   label: "Modern Slim",    accent: "#0ea5e9", header: "split",         table: "minimal", font: "Helvetica" },
  "bold-header":   { id: "bold-header",   label: "Bold Header",    accent: "#1e293b", header: "banner",        table: "clean",   font: "Helvetica" },
  "sidebar-left":  { id: "sidebar-left",  label: "Sidebar Left",   accent: "#2563eb", header: "left-sidebar",  table: "clean",   font: "Helvetica" },
  "sidebar-right": { id: "sidebar-right", label: "Sidebar Right",  accent: "#7c3aed", header: "right-sidebar", table: "clean",   font: "Helvetica" },
  "minimal-mono":  { id: "minimal-mono",  label: "Minimal Mono",   accent: "#374151", header: "stacked",       table: "minimal", font: "Helvetica" },
  "boxed":         { id: "boxed",         label: "Boxed",          accent: "#059669", header: "boxed",         table: "grid",    font: "Helvetica" },
  "serif-formal":  { id: "serif-formal",  label: "Serif Formal",   accent: "#7f1d1d", header: "serif",         table: "clean",   font: "Times-Roman" },
  "compact-dense": { id: "compact-dense", label: "Compact Dense",  accent: "#111827", header: "split",         table: "striped", font: "Helvetica", compact: true },
  "banner-top":    { id: "banner-top",    label: "Banner Top",     accent: "#dc2626", header: "banner",        table: "striped", font: "Helvetica" },
};

export function toDocInvoice(inv: Invoice): PdfDoc {
  return {
    kind: "invoice", number: inv.invoice_number, date: inv.invoice_date,
    dueLabel: "Due", dueDate: inv.due_date,
    quote_ref: inv.quote_ref,
    subject: inv.subject, contact_person: inv.contact_person,
    project_location: inv.project_location,
    subtotal: Number(inv.subtotal), discount: Number(inv.discount), total: Number(inv.total),
    paid_amount: Number(inv.paid_amount), balance_due: Number(inv.balance_due),
    notes: inv.notes, terms: inv.terms, delivery: inv.delivery, additional_note: inv.additional_note,
    show_bank: inv.show_bank ?? true, show_terms: inv.show_terms ?? true, show_delivery: inv.show_delivery ?? true,
    show_signature: inv.show_signature ?? true, show_seal: inv.show_seal ?? true,
    show_status_stamp: inv.show_status_stamp ?? true,
    status: inv.status,
    images: inv.images ?? [],
  };
}
export function toDocQuote(q: Quote): PdfDoc {
  return {
    kind: "quote", number: q.quote_number, date: q.quote_date,
    dueLabel: "Valid till", dueDate: q.expiry_date,
    subject: q.subject, contact_person: q.contact_person,
    project_location: q.project_location,
    subtotal: Number(q.subtotal), discount: Number(q.discount), total: Number(q.total),
    notes: q.notes, terms: q.terms, delivery: q.delivery, additional_note: q.additional_note,
    show_bank: q.show_bank ?? true, show_terms: q.show_terms ?? true, show_delivery: q.show_delivery ?? true,
    show_signature: q.show_signature ?? true, show_seal: q.show_seal ?? true,
    show_status_stamp: q.show_status_stamp ?? true,
    status: q.status,
    images: q.images ?? [],
  };
}
export function toPdfItems(items: (InvoiceItem | QuoteItem)[]): PdfItem[] {
  return items.map((it) => ({
    id: it.id, item_name: it.item_name, description: it.description,
    quantity: Number(it.quantity),
    unit_price: Number(it.unit_price), discount: Number(it.discount), amount: Number(it.amount),
    notes: it.notes, show_notes: it.show_notes,
  }));
}

export function resolveTemplate(id?: string | null): TemplateVariant {
  return TEMPLATES[(id as PdfTemplateId) in TEMPLATES ? (id as PdfTemplateId) : "classic"];
}

// Payments-only companion block (rendered below the totals when relevant).
export function PaymentsBlock({ payments, sym, pos }: { payments: Payment[]; sym: string; pos: "before" | "after" }) {
  if (!payments.length) return null;
  return (
    <View style={{ marginTop: 10 }}>
      <Text style={{ fontWeight: 700, fontSize: 10 }}>Payments received</Text>
      {payments.map((p) => (
        <Text key={p.id} style={{ fontSize: 9, color: "#4b5563" }}>
          {p.payment_date} · {p.payment_method} · {money(p.amount, sym, pos)}{p.reference_number ? ` · ${p.reference_number}` : ""}
        </Text>
      ))}
    </View>
  );
}
