import { describe, expect, it } from "vitest";

import {
  addDays,
  clampRange,
  eachDate,
  formatKoreanDate,
  isValidDate,
  lastDayOfMonth,
  monthsInRange,
  thisWeek,
  thisMonthWindow,
  thisWeekend,
  nextWeekend,
  todayInSeoul,
} from "./dates";

describe("this-month window", () => {
  it("runs from today to the last day of the month, including December", () => {
    expect(thisMonthWindow("2026-12-10")).toEqual({ start: "2026-12-10", end: "2026-12-31" });
    expect(thisMonthWindow("2027-02-27")).toEqual({ start: "2027-02-27", end: "2027-02-28" });
  });

  it("clamps a range to the window, or returns null without overlap", () => {
    const window = { start: "2026-12-10", end: "2026-12-31" };
    expect(clampRange({ start: "2026-12-28", end: "2027-01-03" }, window)).toEqual({ start: "2026-12-28", end: "2026-12-31" });
    expect(clampRange({ start: "2026-12-01", end: "2026-12-12" }, window)).toEqual({ start: "2026-12-10", end: "2026-12-12" });
    expect(clampRange({ start: "2027-01-04", end: "2027-01-10" }, window)).toBeNull();
  });
});

describe("todayInSeoul", () => {
  it("uses the Korean calendar date, not UTC", () => {
    // 2026-12-10 16:30 UTC is already 2026-12-11 01:30 in Seoul
    expect(todayInSeoul(new Date("2026-12-10T16:30:00Z"))).toBe("2026-12-11");
  });
});

describe("thisWeek", () => {
  it("runs from today through Sunday", () => {
    // 2026-12-10 is a Thursday
    expect(thisWeek("2026-12-10")).toEqual({ start: "2026-12-10", end: "2026-12-13" });
  });

  it("is a single day on Sunday", () => {
    expect(thisWeek("2026-12-13")).toEqual({ start: "2026-12-13", end: "2026-12-13" });
  });
});

describe("thisWeekend", () => {
  it("covers Friday and Saturday nights from a weekday", () => {
    expect(thisWeekend("2026-12-10")).toEqual({ start: "2026-12-11", end: "2026-12-12" });
  });

  it("keeps only today when it is already Saturday", () => {
    expect(thisWeekend("2026-12-12")).toEqual({ start: "2026-12-12", end: "2026-12-12" });
  });
});

describe("range helpers", () => {
  it("lists dates and months across a month boundary", () => {
    const range = { start: "2026-12-30", end: "2027-01-02" };
    expect(eachDate(range)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(monthsInRange(range)).toEqual(["202612", "202701"]);
  });

  it("handles month ends and leap years", () => {
    expect(lastDayOfMonth("202802")).toBe("2028-02-29");
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
  });

  it("validates real calendar dates only", () => {
    expect(isValidDate("2026-02-30")).toBe(false);
    expect(isValidDate("2026-12-10")).toBe(true);
  });

  it("formats dates in Korean", () => {
    expect(formatKoreanDate("2026-12-12")).toBe("12월 12일 (토)");
  });
});

describe("nextWeekend", () => {
  it("is next week's Friday and Saturday nights", () => {
    expect(nextWeekend("2026-12-10")).toEqual({ start: "2026-12-18", end: "2026-12-19" }); // Thursday
    expect(nextWeekend("2026-12-12")).toEqual({ start: "2026-12-18", end: "2026-12-19" }); // Saturday
    expect(nextWeekend("2026-12-13")).toEqual({ start: "2026-12-18", end: "2026-12-19" }); // Sunday
    expect(nextWeekend("2026-12-14")).toEqual({ start: "2026-12-25", end: "2026-12-26" }); // Monday
  });
});
