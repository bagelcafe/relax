/**
 * The connected TikTok account lives in one httpOnly cookie, sealed with AES-GCM so the
 * access token is neither readable nor forgeable by the browser. The key is derived from
 * the app's client secret, so no extra secret has to be configured; rotating the secret
 * simply signs everyone out.
 */
import type { TikTokToken, TikTokUser } from "./oauth";

export const SESSION_COOKIE = "tiktok_session";
/** Holds `<state>.<PKCE verifier>` between the login redirect and the callback. */
export const STATE_COOKIE = "tiktok_oauth_state";

export function packLoginState(state: string, codeVerifier: string) {
  return `${state}.${codeVerifier}`;
}

export function unpackLoginState(value: string | undefined) {
  const [state, codeVerifier] = value?.split(".") ?? [];
  return state && codeVerifier ? { state, codeVerifier } : null;
}

export type TikTokSession = TikTokToken & Pick<TikTokUser, "displayName" | "avatarUrl">;

const encoder = new TextEncoder();

async function keyFrom(secret: string) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(`tiktok-session:${secret}`));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function sealSession(session: TikTokSession, secret: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyFrom(secret), encoder.encode(JSON.stringify(session)));
  return `${Buffer.from(iv).toString("base64url")}.${Buffer.from(data).toString("base64url")}`;
}

/** Returns null for a missing, tampered, undecryptable or expired session. */
export async function openSession(value: string | undefined, secret: string, now = Date.now()): Promise<TikTokSession | null> {
  if (!value) return null;
  const [iv, data] = value.split(".");
  if (!iv || !data) return null;
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: Buffer.from(iv, "base64url") },
      await keyFrom(secret),
      Buffer.from(data, "base64url"),
    );
    const session = JSON.parse(new TextDecoder().decode(plain)) as TikTokSession;
    return session.expiresAt > now ? session : null;
  } catch {
    return null;
  }
}

/** Shared cookie options: httpOnly, Secure outside local development, sent on TikTok's top-level redirect back. */
export function cookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
