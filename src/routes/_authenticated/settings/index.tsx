import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Moon, Sun, Monitor, Upload, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useFaviconUrl, useSetFaviconUrl } from "@/lib/appSettings";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/settings/")({
  component: SettingsPage,
});

function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { user } = useAuth();
  const { url: faviconUrl, loading: faviconLoading } = useFaviconUrl();
  const setFavicon = useSetFaviconUrl();
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPreview(null);
  }, [faviconUrl]);

  const shown = preview ?? faviconUrl;

  const extractPath = (url: string | null | undefined) => {
    if (!url) return null;
    const m = url.match(/company-assets\/([^?]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  };

  const ALLOWED_TYPES = ["image/png", "image/x-icon", "image/vnd.microsoft.icon", "image/svg+xml", "image/jpeg", "image/webp"];
  const ALLOWED_EXTS = ["png", "ico", "svg", "jpg", "jpeg", "webp"];
  const MAX_BYTES = 1024 * 1024; // 1 MB

  const onPick = async (file: File) => {
    if (!user) return;
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    const typeOk = ALLOWED_TYPES.includes(file.type) || ALLOWED_EXTS.includes(ext);
    if (!typeOk) {
      toast.error("Unsupported file type. Use PNG, ICO, SVG, JPG or WEBP.");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error(`File too large. Max ${Math.round(MAX_BYTES / 1024)} KB.`);
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    const local = URL.createObjectURL(file);
    setPreview(local);
    setUploading(true);

    try {
      const path = `${user.id}/favicon-${Date.now()}.${ext || "png"}`;
      const { error } = await supabase.storage.from("company-assets").upload(path, file, { upsert: true });
      if (error) throw error;
      const { data: signed, error: sErr } = await supabase.storage
        .from("company-assets")
        .createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
      if (sErr) throw sErr;
      const url = signed?.signedUrl ?? null;
      await setFavicon.mutateAsync(url);
      toast.success("Favicon updated");
    } catch (e) {
      toast.error((e as Error).message);
      setPreview(null);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const onRemove = async () => {
    try {
      const path = extractPath(faviconUrl);
      if (path) {
        await supabase.storage.from("company-assets").remove([path]);
      }
      await setFavicon.mutateAsync(null);
      setPreview(null);
      toast.success("Favicon removed");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="space-y-4 max-w-3xl">
      <div><h1 className="text-2xl font-bold">Settings</h1><p className="text-sm text-muted-foreground">Preferences and account.</p></div>
      <Card>
        <CardHeader><CardTitle>Account</CardTitle></CardHeader>
        <CardContent className="text-sm">
          <div><span className="text-muted-foreground">Email:</span> {user?.email}</div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Theme</CardTitle></CardHeader>
        <CardContent className="flex gap-2">
          <Button variant={theme === "light" ? "default" : "outline"} onClick={() => setTheme("light")}><Sun className="h-4 w-4 mr-1" /> Light</Button>
          <Button variant={theme === "dark" ? "default" : "outline"} onClick={() => setTheme("dark")}><Moon className="h-4 w-4 mr-1" /> Dark</Button>
          <Button variant={theme === "system" ? "default" : "outline"} onClick={() => setTheme("system")}><Monitor className="h-4 w-4 mr-1" /> System</Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Favicon</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Upload a small square image (PNG, ICO, SVG, JPG or WEBP, max 1 MB) shown in the browser tab.
          </p>
          <div className="flex items-center gap-4">
            <div className="relative">
              <div className="border rounded-md h-24 w-24 flex items-center justify-center bg-muted/30 overflow-hidden">
                {faviconLoading ? (
                  <span className="text-xs text-muted-foreground">…</span>
                ) : shown ? (
                  <img src={shown} alt="favicon preview" className="max-h-full max-w-full object-contain" />
                ) : (
                  <Upload className="h-6 w-6 text-muted-foreground" />
                )}
              </div>
              {shown && !uploading && (
                <button
                  type="button"
                  onClick={onRemove}
                  aria-label="Remove favicon"
                  className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-red-600 text-white flex items-center justify-center shadow hover:bg-red-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="flex-1 space-y-2">
              <Input
                ref={fileRef}
                type="file"
                accept="image/png,image/x-icon,image/svg+xml,image/jpeg,image/webp,.ico"
                disabled={uploading}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(f); }}
              />
              {uploading && <div className="text-xs text-muted-foreground">Uploading…</div>}
            </div>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Defaults</CardTitle></CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Per-company defaults (currency, prefixes, bank & terms) live in each company's edit page under Companies.
        </CardContent>
      </Card>
    </div>
  );
}
