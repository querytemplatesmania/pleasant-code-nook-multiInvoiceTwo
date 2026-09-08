# Plan — 6 requested changes

Because this touches DB schema, every form, every list page, and the PDF layer, I'll ship it in **4 phases** so each phase is verifiable in the preview before moving on. Say "go" and I'll start with Phase 1 (or tell me to reorder / start with a specific item).

---

## Phase 1 — Schema + data model (foundation for everything else)

Migration on `invoices` and `quotes`:

- **Add** `subject text`, `contact_person text`
- **Add PDF visibility toggles** (default true): `show_bank boolean`, `show_terms boolean`, `show_delivery boolean`, `show_signature boolean`, `show_seal boolean`
- **Remove GST & tax fully**:
  - Drop columns `gst_percent`, `gst_amount` from `invoices` and `quotes`
  - Drop column `tax` from `invoice_items` and `quote_items`
  - Recompute `total = subtotal - discount + shipping`
  - Remove any `gst_registered` / `gst_number` UI dependency (kept in `companies` table but hidden in UI — DB drop optional; confirm if you want it fully removed from `companies` too)

## Phase 2 — Forms (invoice + quote)

- Add **Subject** and **Contact Person Name** inputs
- Add 5 **show on PDF** switches (Bank details, Terms & conditions, Delivery, Signature, Seal)
- Remove GST % input, GST amount row, and per-item Tax % column
- Replace client `<Select>` with a **searchable combobox** (shadcn `Command` + `Popover`) — used on both invoice and quote forms and on the Clients page company filter
- Mobile: bump input `h-11 text-base` on all numeric fields so 5-digit numbers like `10000` are easy to type

## Phase 3 — List pages (Clients, Invoices, Quotes, Companies, Payments)

- Shared `<DataToolbar>` with a search input + relevant filters:
  - Clients: text search
  - Invoices: search + status filter + company filter
  - Quotes: search + status filter + company filter
  - Companies: text search
  - Payments: search + method filter + date range
- Shared `<Pagination>` (page size **15**, page-size selector 15/30/50)
- Responsive: stacked cards on mobile (`sm:` breakpoint), table on desktop; larger tap targets

## Phase 4 — PDF templates (10 designs)

- Refactor `InvoicePdf.tsx` into a `templates/` folder, one file per design, all consuming the same `{invoice|quote, items, company, client}` props
- All templates respect the 5 show/hide toggles and the new Subject / Contact Person fields
- Standard A4 layout, safe margins, `wrap={false}` on rows, page-break-safe header/footer
- **Overlap self-check**: a small node script that renders each template with a stress fixture (long item names, many rows, long notes) to PDF, converts to images with `pdftoppm`, and asserts no row extends past the footer band. Runs locally when I finish the templates and I'll paste the results.
- User picks the active template per company (new field `companies.pdf_template text default 'classic'`) with a live thumbnail selector in Company settings

Template shortlist (all monochrome-friendly, one accent color from the app theme):
`classic`, `modern-slim`, `bold-header`, `sidebar-left`, `sidebar-right`, `minimal-mono`, `boxed`, `serif-formal`, `compact-dense`, `banner-top`

---

## Technical notes

- All new columns nullable / defaulted so existing rows keep working during the migration
- `resolveNotes/Terms/Delivery` still fall back to company defaults; the new toggles gate whether the block renders at all
- Searchable client dropdown is a headless `Command` list — no new deps
- Pagination uses Supabase `.range(from, to)` + `count: 'exact'` for total pages
- GST removal is destructive; once dropped, historical GST amounts are gone. Confirm you're OK with that before Phase 1 runs.

---

## Open questions before I start

1. **GST columns on `companies`** (`gst_registered`, `gst_number`) — drop these too, or just hide in UI?
2. **Historical GST data** on existing invoices — OK to drop the columns (data lost), or should I keep the columns and just stop using them?
3. **Template picker location** — per-company setting (my default), or per-invoice override, or both?

Reply "go" (with answers to the 3 questions, or defaults: hide-not-drop, keep-columns, per-company) and I'll start Phase 1.
