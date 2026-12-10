import { describe, expect, it } from "vitest";

import { classifyDay } from "./status";

const row = (rsrvtAvail: string, rsrvtCnt = 0, wtngCnt = 0, goodsMxmmWtngCnt = 3) => ({
  rsrvtAvail,
  rsrvtCnt,
  wtngCnt,
  goodsMxmmWtngCnt,
});

describe("classifyDay", () => {
  it("treats an open night without reservations as available", () => {
    expect(classifyDay(row("Y"))).toBe("available");
  });

  it("offers the waitlist while waitlist slots remain", () => {
    expect(classifyDay(row("Y", 1, 2, 3))).toBe("waitlist");
  });

  it("marks the night full once the waitlist is used up", () => {
    expect(classifyDay(row("Y", 1, 3, 3))).toBe("full");
    expect(classifyDay(row("Y", 1, 0, 0))).toBe("full");
  });

  it("maps foresttrip period codes", () => {
    expect(classifyDay(row("PRIOR"))).toBe("priority");
    expect(classifyDay(row("WEEKEND_DRLTS"))).toBe("lottery");
    expect(classifyDay(row("REPAIR"))).toBe("closed");
    expect(classifyDay(row("PRNSL_DAY"))).toBe("closed");
    expect(classifyDay(row("BEFORE_DATE"))).toBe("unknown");
  });
});
