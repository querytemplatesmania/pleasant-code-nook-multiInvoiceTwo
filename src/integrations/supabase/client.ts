import { createBrowserClient } from "@supabase/ssr";

const SUPABASE_URL = "https://iwdpmehnkhmarinhdqtd.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_kGrvL0dGbnuCset3JIm60Q_az9Wm1Fl";

export const supabase = createBrowserClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
