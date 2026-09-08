// Shared spacing tokens for the "Additional note" block.
// Same numeric scale is consumed by the react-pdf template (points)
// and the web detail pages (via Tailwind classes) so the block reads
// the same on-screen and in the exported PDF.

export const ADDITIONAL_NOTE_TOKENS = {
  /** Vertical gap between the block and its siblings. */
  gap: 16,
  /** Inner padding of the box. */
  padding: 12,
  /** Space between the "ADDITIONAL NOTE" label and the body. */
  titleGap: 4,
  /** Corner radius. */
  radius: 4,
  /** Border thickness (PDF units). */
  borderWidth: 0.5,
  /** Body line-height multiplier. */
  lineHeight: 1.4,
  /** Body font size (PDF points; matches ~text-sm on web). */
  bodyFontSize: 10,
  /** Label font size (PDF points). */
  labelFontSize: 9,
} as const;

// Tailwind class fragments for the web card.
// Internal padding is left to shadcn's Card defaults so the block
// matches sibling cards; only the extra bottom breathing room and
// body line-height are tokenised here.
export const ADDITIONAL_NOTE_CLASSES = {
  /** Extra bottom breathing room so the note never crowds the next card. */
  wrapper: "mb-2",
  /** Body line-height, mirrors ADDITIONAL_NOTE_TOKENS.lineHeight. */
  leading: "leading-[1.4]",
} as const;

