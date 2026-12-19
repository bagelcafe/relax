import { NextResponse, type NextRequest } from "next/server";

import { tiktokCredentials } from "@/lib/env";
import { revokeToken } from "@/lib/tiktok/oauth";
import { openSession, SESSION_COOKIE } from "@/lib/tiktok/session";

/** Disconnects the TikTok account: revokes the token at TikTok (best effort) and clears the session cookie. */
export async function POST(request: NextRequest) {
  const credentials = tiktokCredentials();
  if (credentials) {
    const session = await openSession(request.cookies.get(SESSION_COOKIE)?.value, credentials.clientSecret);
    if (session) {
      await revokeToken({ ...credentials, accessToken: session.accessToken }).catch((cause) => {
        console.warn("[tiktok] revoke failed", cause);
      });
    }
  }
  // 303 so the browser follows the POST with a GET.
  const response = NextResponse.redirect(new URL("/tiktok", request.url), 303);
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
