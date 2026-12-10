import { describe, expect, it } from "vitest";

import { computeMonthlyOccupancy, isBooked, type ReservationRecord } from "./compute";

const rec = (goodsnm: string, stngdt: string, status = "체크아웃", insttid = "111"): ReservationRecord => ({
  insttid,
  insttnm: "대관령 자연휴양림",
  goodsnm,
  stngdt,
  status,
});

describe("isBooked", () => {
  it("counts stays and confirmations but not cancellations or waitlists", () => {
    expect(isBooked("체크아웃")).toBe(true);
    expect(isBooked("예약확정")).toBe(true);
    expect(isBooked("예약취소")).toBe(false);
    expect(isBooked("대기")).toBe(false);
  });
});

describe("computeMonthlyOccupancy", () => {
  it("divides booked room-nights by rooms × days, per forest and month", () => {
    // 2025-03 has 31 days; two rooms are known for forest 111.
    const records = [
      rec("고라니", "20250301"),
      rec("고라니", "20250302"),
      rec("고라니", "20250302"), // duplicate night counts once
      rec("가래나무", "20250307"), // Friday
      rec("가래나무", "20250308", "예약취소"),
    ];
    const [march] = computeMonthlyOccupancy(records, ["202503"]);

    expect(march.forestId).toBe("0111");
    expect(march.roomCount).toBe(2);
    expect(march.bookedNights).toBe(3);
    expect(march.rate).toBeCloseTo(3 / 62);
    expect(march.cancelledCount).toBe(1);
    // Fri/Sat nights in 2025-03: Sat 1,8,15,22,29 + Fri 7,14,21,28 = 9 per room.
    // Booked: 3/1 (Sat) and 3/7 (Fri) → 2 of 18.
    expect(march.weekendRate).toBeCloseTo(2 / 18);
  });

  it("returns zero for months without bookings and ignores months outside the period", () => {
    const result = computeMonthlyOccupancy([rec("고라니", "20250301"), rec("고라니", "20270101")], ["202503", "202504"]);
    expect(result.map((r) => [r.yearMonth, r.bookedNights])).toEqual([
      ["202503", 1],
      ["202504", 0],
    ]);
  });
});
