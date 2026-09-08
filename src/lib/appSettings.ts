import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useSignupEnabled() {
  const { data, isLoading } = useQuery({
    queryKey: ["app-setting", "signup_enabled"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "signup_enabled")
        .maybeSingle();
      if (error) throw error;
      // default: disabled
      return data?.value === true;
    },
  });
  return { enabled: !!data, loading: isLoading };
}

export function useSetSignupEnabled() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (enabled: boolean) => {
      const { error } = await supabase
        .from("app_settings")
        .upsert({ key: "signup_enabled", value: enabled, updated_at: new Date().toISOString() });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["app-setting", "signup_enabled"] }),
  });
}

export function useFaviconUrl() {
  const { data, isLoading } = useQuery({
    queryKey: ["app-setting", "favicon_url"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "favicon_url")
        .maybeSingle();
      if (error) throw error;
      const v = data?.value;
      return typeof v === "string" ? v : null;
    },
  });
  return { url: data ?? null, loading: isLoading };
}

export function useSetFaviconUrl() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (url: string | null) => {
      const { error } = await supabase
        .from("app_settings")
        .upsert({ key: "favicon_url", value: url as unknown as object, updated_at: new Date().toISOString() });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["app-setting", "favicon_url"] }),
  });
}

