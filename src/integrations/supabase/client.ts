import { createBrowserClient } from "@supabase/ssr";

const SUPABASE_URL =
  import.meta.env['VITE_SUPABASE_URL'] ?? "https://ngqsfxjixnixpjhfnjsd.supabase.co";
const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env['VITE_SUPABASE_PUBLISHABLE_KEY'] ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5ncXNmeGppeG5peHBqaGZuanNkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg4ODEyOTgsImV4cCI6MjEwNDQ1NzI5OH0.ZYmFhmvIihKU9n4ijwFz7CyS16Xnlxgq7YpJiQ5u11c";

export const supabase = createBrowserClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
