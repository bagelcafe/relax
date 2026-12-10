import { describe, expect, it } from "vitest";

import { formatNightPrice } from "./labels";

describe("formatNightPrice", () => {
  it("shows one price when every night costs the same", () => {
    expect(formatNightPrice({ min: 106000, max: 106000 })).toBe("1박 106,000원");
  });

  it("shows the cheapest and dearest night as a range", () => {
    expect(formatNightPrice({ min: 58000, max: 106000 })).toBe("1박 58,000–106,000원");
  });

  it("returns null without a price", () => {
    expect(formatNightPrice(null)).toBeNull();
  });
});
