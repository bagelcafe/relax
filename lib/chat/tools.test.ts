import { describe, expect, it } from "vitest";

import { resolvePeople } from "./tools";

describe("resolvePeople", () => {
  it("searches for four people when the user gives no headcount", () => {
    expect(resolvePeople(undefined, undefined)).toBe(4);
  });

  it("keeps the user's headcount", () => {
    expect(resolvePeople(2, undefined)).toBe(2);
  });

  it("drops the filter when the user says headcount does not matter", () => {
    expect(resolvePeople(undefined, true)).toBeUndefined();
  });
});
