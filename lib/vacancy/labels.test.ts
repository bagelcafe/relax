import { describe, expect, it } from "vitest";

import { formatNightPrice } from "./labels";

describe("formatNightPrice", () => {
  const prices = { "2026-12-11": 106000, "2026-12-12": 106000, "2026-12-13": 58000 };

  it("shows one price when every night costs the same", () => {
    expect(formatNightPrice(prices, ["2026-12-11", "2026-12-12"])).toBe("1박 106,000원");
  });

  it("shows the cheapest and dearest night as a range", () => {
    expect(formatNightPrice(prices, ["2026-12-12", "2026-12-13"])).toBe("1박 58,000–106,000원");
  });

  it("returns null without prices for the dates", () => {
    expect(formatNightPrice(undefined, ["2026-12-11"])).toBeNull();
    expect(formatNightPrice(prices, ["2026-12-20"])).toBeNull();
  });
});
