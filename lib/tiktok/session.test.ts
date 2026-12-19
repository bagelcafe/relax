// @vitest-environment node
import { describe, expect, it } from "vitest";

import { openSession, sealSession, type TikTokSession } from "./session";

const session: TikTokSession = {
  accessToken: "act.secret-access-token",
  refreshToken: "rt",
  openId: "oid",
  scope: "user.info.basic",
  expiresAt: 10_000,
  refreshExpiresAt: 20_000,
  displayName: "숲길",
  avatarUrl: null,
};

describe("session cookie", () => {
  it("round-trips without exposing the access token", async () => {
    const sealed = await sealSession(session, "secret");
    expect(sealed).not.toContain("secret-access-token");
    expect(Buffer.from(sealed.split(".")[1], "base64url").toString()).not.toContain("secret-access-token");
    await expect(openSession(sealed, "secret", 5_000)).resolves.toEqual(session);
  });

  it("rejects a cookie sealed with another secret or tampered with", async () => {
    const sealed = await sealSession(session, "secret");
    await expect(openSession(sealed, "other", 5_000)).resolves.toBeNull();
    const [iv, data] = sealed.split(".");
    const flipped = `${iv}.${data.slice(0, -2)}${data.endsWith("A") ? "B" : "A"}${data.slice(-1)}`;
    await expect(openSession(flipped, "secret", 5_000)).resolves.toBeNull();
    await expect(openSession("garbage", "secret", 5_000)).resolves.toBeNull();
    await expect(openSession(undefined, "secret", 5_000)).resolves.toBeNull();
  });

  it("treats an expired access token as signed out", async () => {
    const sealed = await sealSession(session, "secret");
    await expect(openSession(sealed, "secret", 10_000)).resolves.toBeNull();
  });
});
