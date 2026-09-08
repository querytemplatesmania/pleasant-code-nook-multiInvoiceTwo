import { createServerClient } from "@supabase/ssr";
import { getRequestHeader, setCookie } from "@tanstack/react-start/server";

const SUPABASE_URL = "https://iwdpmehnkhmarinhdqtd.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_kGrvL0dGbnuCset3JIm60Q_az9Wm1Fl";

/**
 * Create a Supabase client for use inside server functions / server routes.
 * Reads auth cookies from the incoming request and writes them back via
 * TanStack Start's server response helpers.
 */
export function createSupabaseServerClient() {
  return createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        const cookieHeader = getRequestHeader("cookie") ?? "";
        return cookieHeader
          .split(";")
          .map((c: string) => c.trim())
          .filter(Boolean)
          .map((c: string) => {
            const [name, ...rest] = c.split("=");
            return { name, value: decodeURIComponent(rest.join("=")) };
          });
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            setCookie(name, value, options);
          });
        } catch {
          // Called after response headers were sent — safe to ignore.
        }
      },
    },
  });
}
