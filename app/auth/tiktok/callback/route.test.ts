// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { openSession, SESSION_COOKIE, STATE_COOKIE } from "@/lib/tiktok/session";

import { GET } from "./route";

const ORIGIN = "https://forest-woad.vercel.app";

function callback(query: string, state?: string) {
  return new NextRequest(`${ORIGIN}/auth/tiktok/callback?${query}`, {
    headers: state ? { cookie: `${STATE_COOKIE}=${state}.verifier-1` } : {},
  });
}

beforeEach(() => {
  vi.stubEnv("TICTOK_CLIENT_KEY", "ck");
  vi.stubEnv("TICTOK_SECRET_KEY", "cs");
  vi.stubEnv("TIKTOK_REDIRECT_URI", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("GET /auth/tiktok/callback", () => {
  it("refuses a state that does not match the cookie, without calling TikTok", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const response = await GET(callback("code=c1&state=forged", "real"));
    expect(response.headers.get("location")).toBe(`${ORIGIN}/tiktok?error=invalid_state`);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("passes TikTok's own error (e.g. the user cancelled) to the page", async () => {
    const response = await GET(callback("error=access_denied&state=s1", "s1"));
    expect(response.headers.get("location")).toBe(`${ORIGIN}/tiktok?error=access_denied`);
  });

  it("exchanges the code with the same redirect URI and stores a sealed session", async () => {
    const fetchSpy = vi.fn(async (input: string | URL) =>
      String(input).includes("/oauth/token/")
        ? Response.json({ access_token: "at", refresh_token: "rt", open_id: "oid", scope: "user.info.basic", expires_in: 86400, refresh_expires_in: 86400 * 365 })
        : Response.json({ data: { user: { open_id: "oid", display_name: "숲길" } }, error: { code: "ok" } }),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const response = await GET(callback("code=c1&state=s1", "s1"));

    expect(response.headers.get("location")).toBe(`${ORIGIN}/tiktok?connected=1`);
    const tokenBody = (fetchSpy.mock.calls[0] as unknown as [string, RequestInit])[1].body as URLSearchParams;
    expect(tokenBody.get("redirect_uri")).toBe(`${ORIGIN}/auth/tiktok/callback`);
    expect(tokenBody.get("code_verifier")).toBe("verifier-1");

    const cookie = response.cookies.get(SESSION_COOKIE);
    expect(cookie?.httpOnly).toBe(true);
    const session = await openSession(cookie?.value, "cs");
    expect(session).toMatchObject({ accessToken: "at", openId: "oid", displayName: "숲길" });
    expect(response.cookies.get(STATE_COOKIE)?.value).toBe("");
  });

  it("reports a failed token exchange by TikTok's error code", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "invalid_client", error_description: "bad key", log_id: "L" })));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await GET(callback("code=c1&state=s1", "s1"));
    expect(response.headers.get("location")).toBe(`${ORIGIN}/tiktok?error=invalid_client`);
    expect(response.cookies.get(SESSION_COOKIE)).toBeUndefined();
  });
});
