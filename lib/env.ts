/**
 * Server-side environment access. Variable names are documented in `.env.example`.
 * Every getter returns null instead of throwing so features can degrade gracefully.
 */

const read = (name: string) => {
  const value = process.env[name]?.trim();
  return value ? value : null;
};

export function foresttripCredentials() {
  const id = read("FORESTTRIP_ID");
  const password = read("FORESTTRIP_PASSWORD");
  return id && password ? { id, password } : null;
}

export function forestApiKey() {
  return read("FOREST_API_KEY");
}

export function supabaseServerConfig() {
  const url = read("NEXT_PUBLIC_SUPABASE_URL");
  const key = read("SUPABASE_SECRET_KEY") ?? read("SUPABASE_SERVICE_ROLE_KEY") ?? read("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  return url && key ? { url, key } : null;
}
