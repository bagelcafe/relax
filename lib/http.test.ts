import { describe, expect, it } from "vitest";

import { readJson } from "./http";

describe("readJson", () => {
  it("returns the parsed body of a successful response", async () => {
    await expect(readJson(Response.json({ ok: 1 }))).resolves.toEqual({ ok: 1 });
  });

  it("turns a platform timeout page into a readable message instead of a JSON parse error", async () => {
    const page = new Response("An error occurred with your deployment\n\nFUNCTION_INVOCATION_TIMEOUT", { status: 504 });
    await expect(readJson(page)).rejects.toThrow("숲나들e 응답이 늦어");
  });

  it("uses the API's own error message for JSON errors", async () => {
    await expect(readJson(Response.json({ error: "잘못된 요청입니다." }, { status: 400 }))).rejects.toThrow("잘못된 요청입니다.");
  });
});
