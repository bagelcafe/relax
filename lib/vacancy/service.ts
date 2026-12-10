import { addDays, clampRange, eachDate, fromCompact, monthsInRange, thisMonthWindow, todayInSeoul } from "@/lib/dates";
import { forests as allForests, getForest, type Forest, type ForestType } from "@/lib/forests/catalog";

import { cacheKey, type MemoryPriceCache, type VacancyCache } from "./cache";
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

/**
 * Time one search may spend on foresttrip. The API routes allow 60 s (maxDuration);
 * stopping earlier leaves room to send the forests checked so far as JSON.
 */
export const DEFAULT_SEARCH_BUDGET_MS = 45_000;
/** A forest is not started with less time than this left. */
const MIN_TIME_PER_FOREST_MS = 3_000;

/** foresttrip's room detail accepts at most this many nights per lookup (mxmmStngDayCnt). */
const MAX_NIGHTS_PER_PRICE_LOOKUP = 3;

export type VacancyDeps = {
  source: AvailabilitySource | null;
  cache: VacancyCache;
  priceCache?: MemoryPriceCache;
  now?: () => Date;
  /** Overrides DEFAULT_SEARCH_BUDGET_MS. */
  budgetMs?: number;
};

/** National forests first, then public, then private. */
const TYPE_RANK: Record<ForestType, number> = { national: 0, public: 1, private: 2 };

/**
 * Forests to check. For a whole region, national forests come first so they are
 * always inside the MAX_FORESTS_PER_QUERY cap. Array.sort is stable, so the
 * catalog order is kept within each type.
 */
export function selectForests(query: VacancyQuery): Forest[] {
  if (query.forestIds?.length) {
    return query.forestIds.map(getForest).filter((f): f is Forest => Boolean(f));
  }
  const pool = query.sido ? allForests.filter((forest) => forest.sido === query.sido) : [...allForests];
  return pool.sort((a, b) => TYPE_RANK[a.type] - TYPE_RANK[b.type]);
}

export async function searchVacancy(query: VacancyQuery, deps: VacancyDeps): Promise<VacancyResult> {
  const deadline = Date.now() + (deps.budgetMs ?? DEFAULT_SEARCH_BUDGET_MS);
  const now = deps.now?.() ?? new Date();
  const today = todayInSeoul(now);
  // Only this month is checked: a range that runs past month end is cut at month end.
  const clamped = query.range.end < query.range.start ? null : clampRange(query.range, thisMonthWindow(today));
  const range = clamped ?? query.range;
  const category = query.category ?? "lodging";
  const categoryCode = FACILITY_CATEGORY_CODE[category];

  const candidates = selectForests(query);
  const selected = candidates.slice(0, MAX_FORESTS_PER_QUERY);
  const truncated = candidates.length - selected.length;

  const months = monthsInRange(range);

  const results: ForestVacancy[] = [];
  const failures: ForestVacancyFailure[] = [];

  if (!clamped || !deps.source) {
    const reason = !deps.source ? "not_configured" : "out_of_window";
    for (const forest of selected) failures.push({ forestId: forest.id, forestName: forest.name, reason });
    return { query: { ...query, range }, forests: [], failures, truncated, checkedAt: now.toISOString() };
  }

  const source = deps.source;
  await runWithConcurrency(selected, CONCURRENCY, async (forest) => {
    if (deadline - Date.now() < MIN_TIME_PER_FOREST_MS) {
      failures.push({ forestId: forest.id, forestName: forest.name, reason: "time_budget" });
      return;
    }
    try {
      const vacancy = await beforeDeadline(
        (async () => {
          const monthData: Array<{ value: MonthAvailability; fetchedAt: string }> = [];
          for (const month of months) {
            const key = cacheKey(forest.id, categoryCode, month);
            const cached = await deps.cache.get(key);
            if (cached) {
              monthData.push(cached);
              continue;
            }
            const value = await source.fetchMonth(forest.id, categoryCode, month, { deadline });
            const entry = { value, fetchedAt: new Date().toISOString() };
            await deps.cache.set(key, entry);
            monthData.push(entry);
          }
          return buildForestVacancy(forest, category, range, monthData, query.people);
        })(),
        deadline,
      );
      if (source.fetchPrices && deps.priceCache) {
        // Prices are optional: whatever is known by the deadline is kept.
        await beforeDeadline(attachPrices(vacancy, source, deps.priceCache), deadline).catch(() => undefined);
      }
      results.push(vacancy);
    } catch (error) {
      const reason = error instanceof VacancyError ? error.reason : "upstream_error";
      failures.push({ forestId: forest.id, forestName: forest.name, reason });
    }
  });

  // National first; within a type, forests with more open nights first.
  results.sort(
    (a, b) =>
      TYPE_RANK[a.forestType] - TYPE_RANK[b.forestType] ||
      b.availableDates.length - a.availableDates.length ||
      a.forestName.localeCompare(b.forestName, "ko"),
  );
  const rankOf = (id: string) => TYPE_RANK[getForest(id)?.type ?? "private"];
  failures.sort((a, b) => rankOf(a.forestId) - rankOf(b.forestId));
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

/**
 * Adds nightly prices to the rooms shown. Rooms of the same kind, capacity and
 * area share a price at foresttrip, so one room per group is asked, in chunks of
 * at most three nights, and answers are cached for a day. A failed lookup only
 * leaves prices out; it never fails the vacancy result.
 */
export async function attachPrices(vacancy: ForestVacancy, source: AvailabilitySource, cache: MemoryPriceCache) {
  if (!source.fetchPrices || vacancy.rooms.length === 0) return;
  const dates = Object.keys(vacancy.rooms[0].days).sort();
  const groups = new Map<string, RoomAvailability[]>();
  for (const room of vacancy.rooms) {
    const key = `${room.kind}|${room.capacity ?? ""}|${room.area ?? ""}`;
    groups.set(key, [...(groups.get(key) ?? []), room]);
  }

  for (const rooms of groups.values()) {
    const representative = rooms[0];
    const cacheKeyFor = (date: string) => `${vacancy.forestId}:${representative.goodsId}:${date}`;
    const prices: Record<string, number> = {};
    for (const date of dates) {
      const hit = cache.get(cacheKeyFor(date));
      if (hit !== null) prices[date] = hit;
    }
    const missing = dates.filter((date) => prices[date] === undefined);
    let i = 0;
    while (i < missing.length) {
      const start = missing[i];
      // Only consecutive nights can share one lookup.
      let nights = 1;
      while (nights < MAX_NIGHTS_PER_PRICE_LOOKUP && missing[i + nights] === addDays(start, nights)) nights += 1;
      i += nights;
      try {
        for (const { date, price } of await source.fetchPrices(vacancy.forestId, representative.goodsId, start, nights)) {
          prices[date] = price;
          cache.set(cacheKeyFor(date), price);
        }
      } catch {
        // Prices are extra information; keep the vacancy result.
      }
    }
    if (Object.keys(prices).length === 0) continue;
    for (const room of rooms) room.prices = prices;
  }
}

function countAvailable(days: Record<string, DayStatus>) {
  return Object.values(days).filter((d) => d === "available").length;
}

function toNumber(value: string | null | undefined): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Settles with `work`, or rejects with `time_budget` at `deadline`, whichever comes first. */
function beforeDeadline<T>(work: Promise<T>, deadline: number): Promise<T> {
  work.catch(() => undefined); // a late failure after the deadline must not go unhandled
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new VacancyError("time_budget")), Math.max(0, deadline - Date.now()));
  });
  return Promise.race([work, expired]).finally(() => clearTimeout(timer));
}

async function runWithConcurrency<T>(items: T[], limit: number, worker: (item: T) => Promise<void>) {
  const queue = [...items];
  const runners = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await worker(item);
  });
  await Promise.all(runners);
}
