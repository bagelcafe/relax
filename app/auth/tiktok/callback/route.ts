import { NextResponse, type NextRequest } from "next/server";

import { tiktokCredentials, tiktokRedirectUri } from "@/lib/env";
import { exchangeCode, fetchUser, redirectUriFor, TikTokOAuthError } from "@/lib/tiktok/oauth";
import { cookieOptions, sealSession, SESSION_COOKIE, STATE_COOKIE, unpackLoginState } from "@/lib/tiktok/session";

function finish(request: NextRequest, query: string) {
  const response = NextResponse.redirect(new URL(`/tiktok?${query}`, request.url));
  response.cookies.delete(STATE_COOKIE);
  return response;
}

/** TikTok redirects here after the user approves or cancels; the code is exchanged for a token server-side. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const error = params.get("error");
  if (error) return finish(request, `error=${encodeURIComponent(error)}`);

  const state = params.get("state");
  const login = unpackLoginState(request.cookies.get(STATE_COOKIE)?.value);
  if (!state || !login || state !== login.state) return finish(request, "error=invalid_state");

  const code = params.get("code");
  if (!code) return finish(request, "error=missing_code");

  const credentials = tiktokCredentials();
  if (!credentials) return finish(request, "error=not_configured");

  try {
    const token = await exchangeCode({
      ...credentials,
      code,
      codeVerifier: login.codeVerifier,
      redirectUri: redirectUriFor(request.url, tiktokRedirectUri()),
    });
    // The profile only decorates the page, so a failure here does not undo the login.
    const user = await fetchUser(token.accessToken).catch((cause) => {
      console.warn("[tiktok] user info failed", cause);
      return null;
    });
    const sealed = await sealSession(
      { ...token, displayName: user?.displayName ?? null, avatarUrl: user?.avatarUrl ?? null },
      credentials.clientSecret,
    );
    const response = finish(request, "connected=1");
    const maxAge = Math.max(0, Math.floor((token.refreshExpiresAt - Date.now()) / 1000));
    response.cookies.set(SESSION_COOKIE, sealed, cookieOptions(maxAge || 24 * 60 * 60));
    return response;
  } catch (cause) {
    console.error("[tiktok] token exchange failed", cause);
    const code = cause instanceof TikTokOAuthError ? cause.code : "token_exchange_failed";
    return finish(request, `error=${encodeURIComponent(code)}`);
  }
}
