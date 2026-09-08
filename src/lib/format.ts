export function formatMoney(amount: number, symbol = "$", position: "before" | "after" = "before") {
  const v = (Number(amount) || 0).toFixed(2);
  return position === "before" ? `${symbol}${v}` : `${v}${symbol}`;
}

export function formatDate(d: string | Date | null | undefined) {
  if (!d) return "-";
  const dt = typeof d === "string" ? new Date(d) : d;
  if (isNaN(dt.getTime())) return "-";
  return dt.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "2-digit" });
}

import type { InvoiceStatus } from "@/lib/db";

/**
 * Derive the effective status of an invoice: promotes Sent/Partial to
 * "Overdue" when the due date has passed and there's still a balance.
 * Draft/Paid/Cancelled are never overridden.
 */
export function deriveInvoiceStatus(inv: {
  status: InvoiceStatus;
  due_date: string | null;
  balance_due: number | string;
}): InvoiceStatus {
  if (inv.status === "Draft" || inv.status === "Paid" || inv.status === "Cancelled") return inv.status;
  if (!inv.due_date) return inv.status;
  const bal = Number(inv.balance_due || 0);
  if (bal <= 0) return inv.status;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const due = new Date(inv.due_date); due.setHours(0, 0, 0, 0);
  return due < today ? "Overdue" : inv.status;
}

