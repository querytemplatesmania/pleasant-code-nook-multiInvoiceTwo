import { useEffect, useRef, useState, type ReactElement } from "react";
import { Loader2 } from "lucide-react";

/**
 * Live PDF preview. Re-renders the given react-pdf document to a blob URL
 * whenever `deps` change (debounced), and shows it in an <iframe>.
 *
 * Import at top level is safe from the authenticated subtree because
 * `_authenticated/route.tsx` disables SSR; @react-pdf/renderer is still
 * lazy-loaded so it never enters other SSR bundles.
 */
export function PdfPreview({
  doc,
  deps,
  height = 720,
  debounceMs = 400,
}: {
  doc: ReactElement | null;
  deps: unknown[];
  height?: number;
  debounceMs?: number;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const lastUrl = useRef<string | null>(null);
  const gen = useRef(0);

  useEffect(() => {
    if (!doc) return;
    const my = ++gen.current;
    const t = setTimeout(async () => {
      setBusy(true);
      setErr(null);
      try {
        const { pdf } = await import("@react-pdf/renderer");
        const blob = await pdf(doc as Parameters<typeof pdf>[0]).toBlob();
        if (my !== gen.current) return; // superseded
        const next = URL.createObjectURL(blob);
        if (lastUrl.current) URL.revokeObjectURL(lastUrl.current);
        lastUrl.current = next;
        setUrl(next);
      } catch (e) {
        if (my === gen.current) setErr((e as Error).message);
      } finally {
        if (my === gen.current) setBusy(false);
      }
    }, debounceMs);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => () => { if (lastUrl.current) URL.revokeObjectURL(lastUrl.current); }, []);

  return (
    <div className="relative border rounded-md overflow-hidden bg-muted/30" style={{ height }}>
      {url ? (
        <iframe title="PDF preview" src={`${url}#toolbar=0&navpanes=0`} className="w-full h-full" />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-xs text-muted-foreground">
          {err ? `Preview error: ${err}` : "Preparing preview…"}
        </div>
      )}
      {busy && (
        <div className="absolute top-2 right-2 flex items-center gap-1 rounded-md bg-background/90 px-2 py-1 text-xs text-muted-foreground shadow">
          <Loader2 className="h-3 w-3 animate-spin" /> Updating…
        </div>
      )}
    </div>
  );
}
