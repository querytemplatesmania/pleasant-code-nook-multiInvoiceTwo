// Sensible fallback text used when neither the document nor the company defines
// Notes / Terms / Delivery. Kept short and neutral so they read well on PDFs.

export const DEFAULT_NOTES =
  "Please make payment via bank transfer to the account details provided on your quotation or contact us for our banking information.";

export const DEFAULT_TERMS =
  "Payment is due within 30 days of invoice date. Late payments may incur additional charges. Goods and services remain the property of the seller until paid in full.";

export const DEFAULT_DELIVERY =
  "Standard delivery within agreed lead time. Please contact us to arrange collection or delivery details.";

export function resolveNotes(doc?: string | null, company?: string | null) {
  return (doc && doc.trim()) || (company && company.trim()) || DEFAULT_NOTES;
}
export function resolveTerms(doc?: string | null, company?: string | null) {
  return (doc && doc.trim()) || (company && company.trim()) || DEFAULT_TERMS;
}
export function resolveDelivery(doc?: string | null, company?: string | null) {
  return (doc && doc.trim()) || (company && company.trim()) || DEFAULT_DELIVERY;
}
