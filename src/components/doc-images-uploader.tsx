import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Trash2, Loader2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { parseDocImages, serializeDocImage } from "@/lib/doc-images";

export const MAX_DOC_IMAGES = 10;

/**
 * Optional image attachments for an invoice / quote.
 * Files go to the existing `company-assets` bucket under `<user>/docs/…`
 * and we persist long-lived signed URLs so the PDF renderer can fetch them.
 * Each image can carry a caption that renders as a heading above it.
 */
export function DocImagesUploader({
  images,
  onChange,
  title = "Images (optional)",
}: {
  images: string[];
  onChange: (next: string[]) => void;
  title?: string;
}) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const parsed = parseDocImages(images);

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const room = MAX_DOC_IMAGES - parsed.length;
    if (room <= 0) {
      toast.error(`You can attach up to ${MAX_DOC_IMAGES} images.`);
      return;
    }
    const picked = Array.from(files).slice(0, room);
    if (files.length > room) toast.warning(`Only ${room} more image${room === 1 ? "" : "s"} added — limit is ${MAX_DOC_IMAGES}.`);
    setBusy(true);
    const added: string[] = [];
    for (const file of picked) {
      const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
      const path = `${user!.id}/docs/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safe}`;
      const { error } = await supabase.storage.from("company-assets").upload(path, file, { upsert: true });
      if (error) { toast.error(error.message); continue; }
      const { data: signed } = await supabase.storage
        .from("company-assets")
        .createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
      if (signed?.signedUrl) added.push(signed.signedUrl);
    }
    setBusy(false);
    if (added.length) {
      onChange([...images, ...added]);
      toast.success(`${added.length} image${added.length === 1 ? "" : "s"} uploaded`);
    }
  };

  const setCaption = (index: number, caption: string) => {
    onChange(parsed.map((img, i) => serializeDocImage(i === index ? { ...img, caption } : img)));
  };

  const remove = (index: number) => {
    onChange(parsed.filter((_, i) => i !== index).map(serializeDocImage));
  };

  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <Input
            type="file"
            accept="image/*"
            multiple
            disabled={busy || parsed.length >= MAX_DOC_IMAGES}
            onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }}
            className="max-w-xs"
          />
          {busy && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
          <span className="text-xs text-muted-foreground">
            {parsed.length}/{MAX_DOC_IMAGES} attached · shown full width at the end of the PDF
          </span>
        </div>
        {parsed.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {parsed.map((img, i) => (
              <div key={`${img.url}-${i}`} className="space-y-2">
                <div className="relative group rounded-md border overflow-hidden bg-muted/30">
                  <img src={img.url} alt={img.caption || `Attachment ${i + 1}`} className="w-full h-24 object-cover" />
                  <Button
                    type="button"
                    size="icon"
                    variant="secondary"
                    className="absolute top-1 right-1 h-7 w-7"
                    onClick={() => remove(i)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                  </Button>
                </div>
                <Input
                  value={img.caption}
                  placeholder="Caption (heading)"
                  onChange={(e) => setCaption(i, e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
