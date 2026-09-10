/**
 * Document image attachments are stored in a `text[]` column.
 * Legacy rows hold a plain URL; new rows hold a JSON string
 * `{"url":"…","caption":"…"}` so each image can carry a heading.
 */
export type DocImage = { url: string; caption: string };

export function parseDocImage(entry: string): DocImage {
  if (entry?.trim().startsWith("{")) {
    try {
      const o = JSON.parse(entry) as Partial<DocImage>;
      if (typeof o?.url === "string") return { url: o.url, caption: typeof o.caption === "string" ? o.caption : "" };
    } catch {
      /* fall through to plain URL */
    }
  }
  return { url: entry, caption: "" };
}

export function parseDocImages(entries?: string[] | null): DocImage[] {
  return (entries ?? []).filter(Boolean).map(parseDocImage);
}

export function serializeDocImage(img: DocImage): string {
  return img.caption?.trim() ? JSON.stringify({ url: img.url, caption: img.caption.trim() }) : img.url;
}
