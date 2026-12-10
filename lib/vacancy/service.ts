import { eachDate, fromCompact, monthsInRange, todayInSeoul } from "@/lib/dates";
import { forests as allForests, getForest, type Forest } from "@/lib/forests/catalog";

import { cacheKey, type VacancyCache } from "./cache";
import { VacancyError, type AvailabilitySource, type MonthAvailability } from "./foresttrip-client";
import { classifyDay } from "./status";
import {
  FACILITY_CATEGORY_CODE,
  type DayStatus,
  type ForestVacancy,
  type ForestVacancyFailure,
  type RoomAvailability,
  type VacancyQuery,
  type VacancyResult,
} from "./types";

/** Upper bound of forests checked per request, to keep load on foresttrip low. */
export const MAX_FORESTS_PER_QUERY = 10;
const CONCURRENCY = 3;

export type VacancyDeps = {
  source: AvailabilitySource | null;
  cache: VacancyCache;
  now?: () => Date;
};

/** foresttrip's month view only offers the current month and the next two. */
export function bookableMonths(today: string): string[] {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)) - 1;
  return [0, 1, 2].map((offset) => {
    const d = new Date(Date.UTC(year, month + offset, 1));
    return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

export function selectForests(query: VacancyQuery): Forest[] {
  if (query.forestIds?.length) {
    return query.forestIds.map(getForest).filter((f): f is Forest => Boolean(f));
  }
  if (query.sido) return allForests.filter((forest) => forest.sido === query.sido);
  return [...allForests];
}

export async function searchVacancy(query: VacancyQuery, deps: VacancyDeps): Promise<VacancyResult> {
  const now = deps.now?.() ?? new Date();
  const today = todayInSeoul(now);
  const range = { start: query.range.start < today ? today : query.range.start, end: query.range.end };
  const category = query.category ?? "lodging";
  const categoryCode = FACILITY_CATEGORY_CODE[category];

  const candidates = selectForests(query);
  const selected = candidates.slice(0, MAX_FORESTS_PER_QUERY);
  const truncated = candidates.length - selected.length;

  const months = monthsInRange(range);
  const allowedMonths = new Set(bookableMonths(today));
  const outOfWindow = months.some((m) => !allowedMonths.has(m));

  const results: ForestVacancy[] = [];
  const failures: ForestVacancyFailure[] = [];

  if (range.end < range.start || outOfWindow || !deps.source) {
    const reason = !deps.source ? "not_configured" : "out_of_window";
    for (const forest of selected) failures.push({ forestId: forest.id, forestName: forest.name, reason });
    return { query: { ...query, range }, forests: [], failures, truncated, checkedAt: now.toISOString() };
  }

  const source = deps.source;
  await runWithConcurrency(selected, CONCURRENCY, async (forest) => {
    try {
      const monthData: Array<{ value: MonthAvailability; fetchedAt: string }> = [];
      for (const month of months) {
        const key = cacheKey(forest.id, categoryCode, month);
        const cached = await deps.cache.get(key);
        if (cached) {
          monthData.push(cached);
          continue;
        }
        const entry = { value: await source.fetchMonth(forest.id, categoryCode, month), fetchedAt: new Date().toISOString() };
        await deps.cache.set(key, entry);
        monthData.push(entry);
      }
      results.push(buildForestVacancy(forest, category, range, monthData, query.people));
    } catch (error) {
      const reason = error instanceof VacancyError ? error.reason : "upstream_error";
      failures.push({ forestId: forest.id, forestName: forest.name, reason });
    }
  });

  results.sort(
    (a, b) => b.availableDates.length - a.availableDates.length || a.forestName.localeCompare(b.forestName, "ko"),
  );
  return { query: { ...query, range }, forests: results, failures, truncated, checkedAt: now.toISOString() };
}

export function buildForestVacancy(
  forest: Forest,
  category: ForestVacancy["category"],
  range: VacancyQuery["range"],
  monthData: Array<{ value: MonthAvailability; fetchedAt: string }>,
  people?: number,
): ForestVacancy {
  const dates = eachDate(range);
  const wanted = new Set(dates);
  const rooms = new Map<string, RoomAvailability>();

  for (const { value } of monthData) {
    for (const row of value.rows) {
      const date = fromCompact(row.useDt);
      if (!wanted.has(date)) continue;
      const capacity = toNumber(row.mxmmAccptCnt ?? row.mnmmAccptCnt);
      if (people && capacity !== null && capacity < people) continue;
      const room =
        rooms.get(row.goodsId) ??
        ({
          goodsId: row.goodsId,
          name: row.goodsNm,
          kind: row.goodsClsscNm,
          capacity,
          area: row.insttArea ?? null,
          petFriendly: row.cmDogFclFg === "Y",
          days: {},
        } satisfies RoomAvailability);
      room.days[date] = classifyDay(row);
      rooms.set(row.goodsId, room);
    }
  }

  const openRooms = [...rooms.values()].filter((room) => Object.values(room.days).includes("available"));
  const availableDates = dates.filter((date) => openRooms.some((room) => room.days[date] === "available"));
  const fetchedAt = monthData.map((m) => m.fetchedAt).sort()[0] ?? new Date().toISOString();

  return {
    forestId: forest.id,
    forestName: forest.name,
    forestType: forest.type,
    city: forest.city,
    sido: forest.sido,
    category,
    rooms: openRooms.sort((a, b) => countAvailable(b.days) - countAvailable(a.days) || a.name.localeCompare(b.name, "ko")),
    availableDates,
    fetchedAt,
  };
}

function countAvailable(days: Record<string, DayStatus>) {
  return Object.values(days).filter((d) => d === "available").length;
}

function toNumber(value: string | null | undefined): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

async function runWithConcurrency<T>(items: T[], limit: number, worker: (item: T) => Promise<void>) {
  const queue = [...items];
  const runners = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await worker(item);
  });
  await Promise.all(runners);
}
