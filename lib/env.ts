/**
 * Server-side environment access. Variable names are documented in `.env.example`.
 * Every getter returns null instead of throwing so features can degrade gracefully.
 */

const read = (name: string) => {
  const value = process.env[name]?.trim();
  return value ? value : null;
};

export function foresttripCredentials() {
  // FOREST_ID / FOREST_PASSWORD are accepted as shorter spellings of the same account.
  const id = read("FORESTTRIP_ID") ?? read("FOREST_ID");
  const password = read("FORESTTRIP_PASSWORD") ?? read("FOREST_PASSWORD");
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

/**
 * TikTok Login Kit app credentials (TikTok for Developers → app → Client key / Client secret).
 * TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET are accepted as alternative spellings.
 */
export function tiktokCredentials() {
  const clientKey = read("TICTOK_CLIENT_KEY") ?? read("TIKTOK_CLIENT_KEY");
  const clientSecret = read("TICTOK_SECRET_KEY") ?? read("TIKTOK_CLIENT_SECRET");
  return clientKey && clientSecret ? { clientKey, clientSecret } : null;
}

/** Optional override for the Login Kit redirect URI; it must match a URI registered in TikTok exactly. */
export function tiktokRedirectUri() {
  return read("TIKTOK_REDIRECT_URI");
}

const KAKAO_JS_KEY_NAMES = [
  "NEXT_PUBLIC_KAKAO_JS_KEY",
  "NEXT_PUBLIC_KAKAO_JAVASCRIPT_KEY",
  "NEXT_PUBLIC_KAKAO_MAP_KEY",
  "KAKAO_JS_KEY",
  "KAKAO_JAVASCRIPT_KEY",
  "KAKAO_MAP_KEY",
];

/**
 * Kakao JavaScript key for the Maps SDK. It is sent to the browser by design and
 * only works on the domains registered for it in Kakao Developers. Besides the
 * names above, any other KAKAO_* variable that is not a REST, admin or native key
 * is accepted, so an existing .env entry works without renaming.
 */
export function kakaoJavascriptKey(env: Record<string, string | undefined> = process.env) {
  for (const name of KAKAO_JS_KEY_NAMES) {
    const value = env[name]?.trim();
    if (value) return value;
  }
  const fallback = Object.keys(env)
    .filter((name) => /KAKAO/i.test(name) && !/REST|ADMIN|NATIVE|SECRET|CLIENT/i.test(name))
    .sort()
    .map((name) => env[name]?.trim())
    .find(Boolean);
  return fallback ?? null;
}
