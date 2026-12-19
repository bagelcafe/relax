// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { codeChallengeFor } from "@/lib/tiktok/oauth";
import { STATE_COOKIE, unpackLoginState } from "@/lib/tiktok/session";

import { GET } from "./route";

afterEach(() => vi.unstubAllEnvs());

describe("GET /auth/tiktok/login", () => {
  it("redirects to TikTok with a state and PKCE challenge that match the cookie", async () => {
    vi.stubEnv("TICTOK_CLIENT_KEY", "ck");
    vi.stubEnv("TICTOK_SECRET_KEY", "cs");
    vi.stubEnv("TIKTOK_REDIRECT_URI", "");
    const response = await GET(new NextRequest("https://forest-woad.vercel.app/auth/tiktok/login"));

    const location = new URL(response.headers.get("location")!);
    const login = unpackLoginState(response.cookies.get(STATE_COOKIE)?.value);
    expect(location.searchParams.get("redirect_uri")).toBe("https://forest-woad.vercel.app/auth/tiktok/callback");
    expect(location.searchParams.get("state")).toBe(login?.state);
    expect(location.searchParams.get("code_challenge")).toBe(await codeChallengeFor(login!.codeVerifier));
    expect(response.cookies.get(STATE_COOKIE)?.httpOnly).toBe(true);
  });

  it("sends the user back with an explanation when the app keys are missing", async () => {
    vi.stubEnv("TICTOK_CLIENT_KEY", "");
    vi.stubEnv("TICTOK_SECRET_KEY", "");
    vi.stubEnv("TIKTOK_CLIENT_KEY", "");
    vi.stubEnv("TIKTOK_CLIENT_SECRET", "");
    const response = await GET(new NextRequest("https://forest-woad.vercel.app/auth/tiktok/login"));
    expect(response.headers.get("location")).toBe("https://forest-woad.vercel.app/tiktok?error=not_configured");
  });
});
