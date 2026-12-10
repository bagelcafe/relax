import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { supabaseServerConfig } from "@/lib/env";

let client: SupabaseClient | null | undefined;

/** Server-only Supabase client, or null when Supabase is not configured. */
export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const config = supabaseServerConfig();
  client = config
    ? createClient(config.url, config.key, { auth: { persistSession: false, autoRefreshToken: false } })
    : null;
  return client;
}
