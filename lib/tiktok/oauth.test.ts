// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { buildAuthorizeUrl, codeChallengeFor, createCodeVerifier, exchangeCode, fetchUser, redirectUriFor, TikTokOAuthError, TOKEN_URL } from "./oauth";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("redirectUriFor", () => {
  it("uses the site's callback path by default", () => {
    expect(redirectUriFor("https://forest-woad.vercel.app/auth/tiktok/login?x=1", null)).toBe("https://forest-woad.vercel.app/auth/tiktok/callback");
  });

  it("prefers the configured override", () => {
    expect(redirectUriFor("http://localhost:3000/auth/tiktok/login", "https://example.com/cb")).toBe("https://example.com/cb");
  });
});

describe("buildAuthorizeUrl", () => {
  it("sends the client key, scopes, redirect URI and state to TikTok", () => {
    const url = new URL(buildAuthorizeUrl({ clientKey: "ck", redirectUri: "https://a.app/auth/tiktok/callback", state: "s1", codeChallenge: "ch" }));
    expect(url.origin + url.pathname).toBe("https://www.tiktok.com/v2/auth/authorize/");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_key: "ck",
      response_type: "code",
      scope: "user.info.basic",
      redirect_uri: "https://a.app/auth/tiktok/callback",
      state: "s1",
      code_challenge: "ch",
      code_challenge_method: "S256",
    });
  });
});

describe("PKCE", () => {
  it("makes a fresh 64-character unreserved verifier each time", () => {
    const a = createCodeVerifier();
    expect(a).toMatch(/^[A-Za-z0-9_-]{64}$/);
    expect(createCodeVerifier()).not.toBe(a);
  });

  it("hex-encodes the SHA-256 digest as TikTok expects", async () => {
    // sha256("abc")
    await expect(codeChallengeFor("abc")).resolves.toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("exchangeCode", () => {
  it("posts the code as a form and returns the token with absolute expiry times", async () => {
    const fetchImpl = vi.fn(async () =>
      json({ access_token: "at", refresh_token: "rt", open_id: "oid", scope: "user.info.basic", expires_in: 86400, refresh_expires_in: 31536000 }),
    );
    const token = await exchangeCode({ clientKey: "ck", clientSecret: "cs", code: "c1", redirectUri: "https://a.app/cb", codeVerifier: "v1" }, fetchImpl, 1_000);

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(TOKEN_URL);
    expect(Object.fromEntries(init.body as URLSearchParams)).toEqual({
      client_key: "ck",
      client_secret: "cs",
      code: "c1",
      grant_type: "authorization_code",
      redirect_uri: "https://a.app/cb",
      code_verifier: "v1",
    });
    expect(token).toEqual({
      accessToken: "at",
      refreshToken: "rt",
      openId: "oid",
      scope: "user.info.basic",
      expiresAt: 1_000 + 86_400_000,
      refreshExpiresAt: 1_000 + 31_536_000_000,
    });
  });

  it("raises TikTok's error code, description and log id", async () => {
    const fetchImpl = vi.fn(async () => json({ error: "invalid_grant", error_description: "Authorization code is expired.", log_id: "L1" }));
    const failure = exchangeCode({ clientKey: "ck", clientSecret: "cs", code: "old", redirectUri: "https://a.app/cb", codeVerifier: "v" }, fetchImpl);
    await expect(failure).rejects.toBeInstanceOf(TikTokOAuthError);
    await expect(failure).rejects.toMatchObject({ code: "invalid_grant", message: "Authorization code is expired.", logId: "L1" });
  });

  it("reports a non-JSON answer instead of a parse error", async () => {
    const fetchImpl = vi.fn(async () => new Response("<html>bad gateway</html>", { status: 502 }));
    await expect(exchangeCode({ clientKey: "ck", clientSecret: "cs", code: "c", redirectUri: "https://a.app/cb", codeVerifier: "v" }, fetchImpl)).rejects.toMatchObject({
      code: "invalid_response",
    });
  });
});

describe("fetchUser", () => {
  it("reads the profile fields with the bearer token", async () => {
    const fetchImpl = vi.fn(async () =>
      json({ data: { user: { open_id: "oid", display_name: "숲길", avatar_url: "https://p16.tiktokcdn.com/a.jpg" } }, error: { code: "ok", message: "" } }),
    );
    await expect(fetchUser("at", fetchImpl)).resolves.toEqual({ openId: "oid", displayName: "숲길", avatarUrl: "https://p16.tiktokcdn.com/a.jpg" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.searchParams.get("fields")).toBe("open_id,display_name,avatar_url");
    expect(init.headers).toEqual({ Authorization: "Bearer at" });
  });

  it("raises the API error", async () => {
    const fetchImpl = vi.fn(async () => json({ data: {}, error: { code: "access_token_invalid", message: "expired", log_id: "L2" } }, 401));
    await expect(fetchUser("at", fetchImpl)).rejects.toMatchObject({ code: "access_token_invalid", logId: "L2" });
  });
});
