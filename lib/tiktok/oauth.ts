/**
 * TikTok Login Kit for Web (OAuth 2.0 authorization code flow).
 * https://developers.tiktok.com/doc/login-kit-web
 */

export const AUTHORIZE_URL = "https://www.tiktok.com/v2/auth/authorize/";
export const TOKEN_URL = "https://open.tiktokapis.com/v2/oauth/token/";
export const REVOKE_URL = "https://open.tiktokapis.com/v2/oauth/revoke/";
export const USER_INFO_URL = "https://open.tiktokapis.com/v2/user/info/";

/** Scopes requested at login. Content Posting scopes (video.upload, video.publish) are added once those products are approved. */
export const SCOPES = ["user.info.basic"];

export const CALLBACK_PATH = "/auth/tiktok/callback";

type Fetch = typeof fetch;

export interface TikTokCredentials {
  clientKey: string;
  clientSecret: string;
}

export interface TikTokToken {
  accessToken: string;
  refreshToken: string;
  openId: string;
  scope: string;
  /** Epoch milliseconds. */
  expiresAt: number;
  /** Epoch milliseconds. */
  refreshExpiresAt: number;
}

export interface TikTokUser {
  openId: string;
  displayName: string | null;
  avatarUrl: string | null;
}

/** An error TikTok reported, keeping its code and log_id for support requests. */
export class TikTokOAuthError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly logId?: string,
  ) {
    super(message);
    this.name = "TikTokOAuthError";
  }
}

/** The redirect URI sent to TikTok: the configured override, or this site's callback path. */
export function redirectUriFor(requestUrl: string, override: string | null) {
  return override ?? new URL(CALLBACK_PATH, requestUrl).toString();
}

/** A random, URL-safe value for the OAuth `state` parameter. */
export function createState() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Buffer.from(bytes).toString("base64url");
}

/**
 * PKCE verifier: 64 unreserved characters, new for every login.
 * https://developers.tiktok.com/doc/login-kit-desktop
 */
export function createCodeVerifier() {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(48))).toString("base64url");
}

/** TikTok's S256 challenge is the SHA-256 digest **hex**-encoded, unlike RFC 7636's base64url. */
export async function codeChallengeFor(verifier: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return Buffer.from(digest).toString("hex");
}

export function buildAuthorizeUrl({
  clientKey,
  redirectUri,
  state,
  codeChallenge,
}: {
  clientKey: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}) {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("client_key", clientKey);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", SCOPES.join(","));
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

async function readBody(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new TikTokOAuthError("invalid_response", `TikTok returned a non-JSON response (HTTP ${response.status}).`);
  }
}

/** Exchanges the authorization code from the callback for an access token. */
export async function exchangeCode(
  { clientKey, clientSecret, code, redirectUri, codeVerifier }: TikTokCredentials & { code: string; redirectUri: string; codeVerifier: string },
  fetchImpl: Fetch = fetch,
  now = Date.now(),
): Promise<TikTokToken> {
  const response = await fetchImpl(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "Cache-Control": "no-cache" },
    body: new URLSearchParams({
      client_key: clientKey,
      client_secret: clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
    }),
  });
  const body = await readBody(response);
  if (!response.ok || typeof body.error === "string" || typeof body.access_token !== "string") {
    throw new TikTokOAuthError(
      typeof body.error === "string" ? body.error : "token_exchange_failed",
      typeof body.error_description === "string" ? body.error_description : `Token exchange failed (HTTP ${response.status}).`,
      typeof body.log_id === "string" ? body.log_id : undefined,
    );
  }
  return {
    accessToken: body.access_token,
    refreshToken: String(body.refresh_token ?? ""),
    openId: String(body.open_id ?? ""),
    scope: String(body.scope ?? ""),
    expiresAt: now + Number(body.expires_in ?? 0) * 1000,
    refreshExpiresAt: now + Number(body.refresh_expires_in ?? 0) * 1000,
  };
}

/** Reads the connected account's basic profile (needs the user.info.basic scope). */
export async function fetchUser(accessToken: string, fetchImpl: Fetch = fetch): Promise<TikTokUser> {
  const url = new URL(USER_INFO_URL);
  url.searchParams.set("fields", "open_id,display_name,avatar_url");
  const response = await fetchImpl(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  const body = await readBody(response);
  const error = body.error as { code?: string; message?: string; log_id?: string } | undefined;
  if (!response.ok || (error?.code && error.code !== "ok")) {
    throw new TikTokOAuthError(error?.code ?? "user_info_failed", error?.message || `User info failed (HTTP ${response.status}).`, error?.log_id);
  }
  const user = ((body.data as { user?: Record<string, unknown> } | undefined)?.user ?? {}) as Record<string, unknown>;
  return {
    openId: String(user.open_id ?? ""),
    displayName: typeof user.display_name === "string" ? user.display_name : null,
    avatarUrl: typeof user.avatar_url === "string" ? user.avatar_url : null,
  };
}

/** Revokes the access token on TikTok's side; used on logout. */
export async function revokeToken({ clientKey, clientSecret, accessToken }: TikTokCredentials & { accessToken: string }, fetchImpl: Fetch = fetch) {
  const response = await fetchImpl(REVOKE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "Cache-Control": "no-cache" },
    body: new URLSearchParams({ client_key: clientKey, client_secret: clientSecret, token: accessToken }),
  });
  if (!response.ok) {
    const body = await readBody(response).catch(() => ({}) as Record<string, unknown>);
    throw new TikTokOAuthError(typeof body.error === "string" ? body.error : "revoke_failed", `Token revoke failed (HTTP ${response.status}).`);
  }
}
