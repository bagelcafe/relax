/**
 * Date helpers. All service dates are Korean calendar dates (Asia/Seoul),
 * represented as "YYYY-MM-DD" strings so they never shift with server time zones.
 */

export type DateRange = { start: string; end: string };

const DAY_MS = 24 * 60 * 60 * 1000;

export function todayInSeoul(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function toUtc(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function fromUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return fromUtc(new Date(toUtc(date).getTime() + days * DAY_MS));
}

/** 0 = Sunday … 6 = Saturday */
export function weekday(date: string): number {
  return toUtc(date).getUTCDay();
}

export function isValidDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && fromUtc(toUtc(value)) === value;
}

/** "이번 주" = today through this Sunday (Korean week ends on Sunday). */
export function thisWeek(today: string): DateRange {
  const daysToSunday = (7 - weekday(today)) % 7;
  return { start: today, end: addDays(today, daysToSunday) };
}

/** "이번 주말" = the coming Friday/Saturday nights (stay dates), or what is left of them. */
export function thisWeekend(today: string): DateRange {
  const w = weekday(today);
  if (w === 0) return { start: today, end: today };
  if (w === 6) return { start: today, end: today };
  const friday = addDays(today, 5 - w);
  return { start: friday < today ? today : friday, end: addDays(friday, 1) };
}

/** "다음 주말" = Friday and Saturday nights of next week (the week after this Sunday). */
export function nextWeekend(today: string): DateRange {
  const sunday = thisWeek(today).end;
  return { start: addDays(sunday, 5), end: addDays(sunday, 6) };
}

export function eachDate({ start, end }: DateRange): string[] {
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Months ("YYYYMM") touched by a range, in order. */
export function monthsInRange(range: DateRange): string[] {
  return [...new Set(eachDate(range).map((d) => d.slice(0, 7).replace("-", "")))];
}

export function lastDayOfMonth(yyyymm: string): string {
  const y = Number(yyyymm.slice(0, 4));
  const m = Number(yyyymm.slice(4, 6));
  return fromUtc(new Date(Date.UTC(y, m, 0)));
}

/** The only window the service checks: today through the last day of this month. */
export function thisMonthWindow(today: string): DateRange {
  return { start: today, end: lastDayOfMonth(today.slice(0, 7).replace("-", "")) };
}

/** The part of `range` inside `window`, or null when they do not overlap. */
export function clampRange(range: DateRange, window: DateRange): DateRange | null {
  const start = range.start > window.start ? range.start : window.start;
  const end = range.end < window.end ? range.end : window.end;
  return start <= end ? { start, end } : null;
}

export function daysInMonth(yyyymm: string): number {
  return Number(lastDayOfMonth(yyyymm).slice(8, 10));
}

/** "YYYYMMDD" -> "YYYY-MM-DD" */
export function fromCompact(value: string): string {
  return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
}

export function toCompact(date: string): string {
  return date.replaceAll("-", "");
}

const WEEKDAY_KO = ["일", "월", "화", "수", "목", "금", "토"];

/** "12월 12일 (금)" */
export function formatKoreanDate(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  return `${m}월 ${d}일 (${WEEKDAY_KO[weekday(date)]})`;
}

export function formatRange(range: DateRange): string {
  return range.start === range.end
    ? formatKoreanDate(range.start)
    : `${formatKoreanDate(range.start)} – ${formatKoreanDate(range.end)}`;
}

export function rangeLength({ start, end }: DateRange): number {
  return Math.round((toUtc(end).getTime() - toUtc(start).getTime()) / DAY_MS) + 1;
}
