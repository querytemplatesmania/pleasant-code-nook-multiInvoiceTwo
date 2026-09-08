import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ADDITIONAL_NOTE_CLASSES } from "./layout";

/**
 * Detail-page rendering of the Additional Note block.
 * Uses shadcn Card defaults for internal padding to stay visually
 * consistent with sibling cards, and adds an explicit bottom margin
 * on top of the parent's `space-y-*` gap so it never crowds the
 * following Bank / Terms / Delivery card.
 */
export function AdditionalNoteCard({ note, className }: { note: string | null | undefined; className?: string }) {
  if (!note || !note.trim()) return null;
  return (
    <Card className={[ADDITIONAL_NOTE_CLASSES.wrapper, className].filter(Boolean).join(" ")}>
      <CardHeader>
        <CardTitle>Additional note</CardTitle>
      </CardHeader>
      <CardContent
        className={`text-sm whitespace-pre-line text-muted-foreground ${ADDITIONAL_NOTE_CLASSES.leading}`}
      >
        {note}
      </CardContent>
    </Card>
  );
}
