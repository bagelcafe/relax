import { NextResponse, type NextRequest } from "next/server";

import { tiktokCredentials, tiktokRedirectUri } from "@/lib/env";
import { buildAuthorizeUrl, codeChallengeFor, createCodeVerifier, createState, redirectUriFor } from "@/lib/tiktok/oauth";
import { cookieOptions, packLoginState, STATE_COOKIE } from "@/lib/tiktok/session";

/** Starts TikTok login: remembers a random state and PKCE verifier in a short-lived cookie and sends the user to TikTok. */
export async function GET(request: NextRequest) {
  const credentials = tiktokCredentials();
  if (!credentials) {
    return NextResponse.redirect(new URL("/tiktok?error=not_configured", request.url));
  }
  const state = createState();
  const codeVerifier = createCodeVerifier();
  const response = NextResponse.redirect(
    buildAuthorizeUrl({
      clientKey: credentials.clientKey,
      redirectUri: redirectUriFor(request.url, tiktokRedirectUri()),
      state,
      codeChallenge: await codeChallengeFor(codeVerifier),
    }),
  );
  response.cookies.set(STATE_COOKIE, packLoginState(state, codeVerifier), cookieOptions(10 * 60));
  return response;
}
