import { supabase } from "@/integrations/supabase/client";

export const PDF_TEMPLATES = [
  "classic",
  "modern-slim",
  "bold-header",
  "sidebar-left",
  "sidebar-right",
  "minimal-mono",
  "boxed",
  "serif-formal",
  "compact-dense",
  "banner-top",
] as const;
export type PdfTemplateId = (typeof PDF_TEMPLATES)[number];

export type Company = {
  id: string;
  user_id: string;
  company_name: string;
  uen: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  postal_code: string | null;
  invoice_prefix: string;
  quote_prefix: string;
  currency_code: string;
  currency_symbol: string;
  symbol_position: "before" | "after";
  bank_details: string | null;
  terms_conditions: string | null;
  delivery_details: string | null;
  logo_url: string | null;
  signature_url: string | null;
  seal_url: string | null;
  pdf_template: PdfTemplateId;
  created_at: string;
  updated_at: string;
};

export type Client = {
  id: string;
  company_id: string;
  client_name: string;
  contact_person: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  postal_code: string | null;
  notes: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
};

export type InvoiceStatus = "Draft" | "Sent" | "Partial" | "Paid" | "Overdue" | "Cancelled";
export type QuoteStatus = "Draft" | "Sent" | "Accepted" | "Rejected" | "Expired";

export type PdfToggles = {
  show_bank: boolean;
  show_terms: boolean;
  show_delivery: boolean;
  show_signature: boolean;
  show_seal: boolean;
};

export type Invoice = {
  id: string;
  company_id: string;
  client_id: string;
  invoice_number: string;
  invoice_date: string;
  due_date: string | null;
  status: InvoiceStatus;
  currency: string;
  subject: string | null;
  contact_person: string | null;
  project_location: string | null;
  subtotal: number;
  discount: number;
  total: number;
  paid_amount: number;
  balance_due: number;
  notes: string | null;
  terms: string | null;
  delivery: string | null;
  additional_note: string | null;
  pdf_template: PdfTemplateId | null;
  quote_ref: string | null;
  show_bank: boolean;
  show_terms: boolean;
  show_delivery: boolean;
  show_signature: boolean;
  show_seal: boolean;
  show_status_stamp: boolean;
  images: string[] | null;
  created_at: string;
  updated_at: string;
};

export type InvoiceItem = {
  id: string;
  invoice_id: string;
  item_name: string;
  description: string | null;
  quantity: number;
  unit: string | null;
  unit_price: number;
  discount: number;
  
  amount: number;
  notes: string | null;
  show_notes: boolean;
  sort_order: number;
};

export type Quote = Omit<Invoice, "paid_amount" | "balance_due" | "due_date" | "status" | "invoice_number" | "invoice_date" | "quote_ref"> & {
  quote_number: string;
  quote_date: string;
  expiry_date: string | null;
  status: QuoteStatus;
};

export type QuoteItem = Omit<InvoiceItem, "invoice_id"> & { quote_id: string };

export type Payment = {
  id: string;
  invoice_id: string;
  payment_date: string;
  amount: number;
  payment_method: "Cash" | "Bank" | "Cheque" | "PayNow" | "Transfer";
  reference_number: string | null;
  remarks: string | null;
  created_at: string;
};

export { supabase };
