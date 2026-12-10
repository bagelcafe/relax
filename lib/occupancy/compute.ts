import { daysInMonth, weekday, fromCompact } from "@/lib/dates";
import { forestIdFromInsttId } from "@/lib/forests/catalog";

/** One record from the 산림청 국립자연휴양림 예약정보 API. */
export type ReservationRecord = {
  insttid: string;
  insttnm: string;
  goodsnm: string;
  stngdt: string; // YYYYMMDD
  status: string;
};

export type MonthlyOccupancy = {
  forestId: string;
  yearMonth: string; // YYYYMM
  /** Booked room-nights ÷ (rooms × days in month), 0–1. */
  rate: number;
  /** Same ratio for Friday and Saturday nights only. */
  weekendRate: number;
  bookedNights: number;
  roomCount: number;
  cancelledCount: number;
};

/** Statuses that never turned into a stay. Everything else (체크아웃, 예약확정 …) counts as booked. */
const NOT_BOOKED = /취소|대기|환불/;

export function isBooked(status: string) {
  return !NOT_BOOKED.test(status);
}

export function isCancelled(status: string) {
  return /취소/.test(status);
}

/**
 * Aggregates raw reservation records into monthly occupancy per forest.
 * Room count per forest = distinct room names seen in the whole period, because
 * the API does not publish inventory. Rooms that were never booked are missed,
 * so rates are estimates (slightly high for rarely booked forests).
 */
export function computeMonthlyOccupancy(records: Iterable<ReservationRecord>, months: string[]): MonthlyOccupancy[] {
  const wanted = new Set(months);
  const rooms = new Map<string, Set<string>>(); // forestId -> room names
  const booked = new Map<string, Set<string>>(); // forestId|month -> "room|date"
  const cancelled = new Map<string, number>();

  for (const record of records) {
    const month = record.stngdt.slice(0, 6);
    if (!wanted.has(month)) continue;
    const forestId = forestIdFromInsttId(record.insttid);
    const key = `${forestId}|${month}`;

    if (!rooms.has(forestId)) rooms.set(forestId, new Set());
    rooms.get(forestId)!.add(record.goodsnm);

    if (isCancelled(record.status)) cancelled.set(key, (cancelled.get(key) ?? 0) + 1);
    if (!isBooked(record.status)) continue;
    if (!booked.has(key)) booked.set(key, new Set());
    booked.get(key)!.add(`${record.goodsnm}|${record.stngdt}`);
  }

  const out: MonthlyOccupancy[] = [];
  for (const [forestId, roomNames] of rooms) {
    const roomCount = roomNames.size;
    for (const month of months) {
      const key = `${forestId}|${month}`;
      const nights = booked.get(key) ?? new Set<string>();
      const days = daysInMonth(month);
      const weekendDays = countWeekendNights(month);
      let weekendBooked = 0;
      for (const entry of nights) {
        const date = fromCompact(entry.slice(entry.lastIndexOf("|") + 1));
        const w = weekday(date);
        if (w === 5 || w === 6) weekendBooked += 1;
      }
      out.push({
        forestId,
        yearMonth: month,
        rate: ratio(nights.size, roomCount * days),
        weekendRate: ratio(weekendBooked, roomCount * weekendDays),
        bookedNights: nights.size,
        roomCount,
        cancelledCount: cancelled.get(key) ?? 0,
      });
    }
  }
  return out;
}

function countWeekendNights(yyyymm: string) {
  let count = 0;
  for (let d = 1; d <= daysInMonth(yyyymm); d += 1) {
    const w = weekday(`${yyyymm.slice(0, 4)}-${yyyymm.slice(4, 6)}-${String(d).padStart(2, "0")}`);
    if (w === 5 || w === 6) count += 1;
  }
  return count;
}

function ratio(numerator: number, denominator: number) {
  return denominator > 0 ? Math.min(1, numerator / denominator) : 0;
}

/** 2025-03 … 2026-02, the 12 months shown on the forest detail page. */
export const OCCUPANCY_MONTHS = [
  "202503", "202504", "202505", "202506", "202507", "202508",
  "202509", "202510", "202511", "202512", "202601", "202602",
];
