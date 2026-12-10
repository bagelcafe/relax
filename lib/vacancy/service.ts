import { addDays, clampRange, eachDate, fromCompact, monthsInRange, thisMonthWindow, todayInSeoul } from "@/lib/dates";
import { forests as allForests, getForest, type Forest, type ForestType } from "@/lib/forests/catalog";
import { getForestInfo } from "@/lib/forests/info";

import { cacheKey, isFresh, type CachedMonth, type PriceBook, type VacancyCache } from "./cache";
import { VacancyError, type AvailabilitySource } from "./foresttrip-client";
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
 * Time one search may spend on foresttrip before answering with the forests checked
 * so far. Unfinished forests keep loading after the response (VacancyDeps.schedule).
 */
export const DEFAULT_SEARCH_BUDGET_MS = 45_000;
/** A forest is not started with less time than this left. */
const MIN_TIME_PER_FOREST_MS = 3_000;

/** foresttrip's room detail accepts at most this many nights per lookup (mxmmStngDayCnt). */
const MAX_NIGHTS_PER_PRICE_LOOKUP = 3;

export type VacancyDeps = {
  source: AvailabilitySource | null;
  cache: VacancyCache;
  now?: () => Date;
  /** Overrides DEFAULT_SEARCH_BUDGET_MS. */
  budgetMs?: number;
  /**
   * Runs work after the response is sent (Next.js `after`). Stale and unfinished
   * forests are refreshed there so the next search is answered from the cache.
   * Without it, nothing is refreshed in the background.
   */
  schedule?: (task: () => Promise<void>) => void;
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
  const cache = deps.cache;
  /** Forests to fetch again after the response: stale, missing prices, or cut off by the deadline. */
  const refreshLater: Forest[] = [];
  // Read the whole region's stored months in one go when the cache supports it.
  const prefetched = cache.getMany
    ? await cache.getMany(selected.flatMap((forest) => months.map((month) => cacheKey(forest.id, categoryCode, month)))).catch(() => null)
    : null;

  await runWithConcurrency(selected, CONCURRENCY, async (forest) => {
    // 1. A region searched before is answered from the cache at once, even if a few hours old.
    const cached = prefetched
      ? pickMonths(prefetched, forest.id, categoryCode, months)
      : await readCachedMonths(cache, forest.id, categoryCode, months);
    if (cached) {
      const vacancy = buildForestVacancy(forest, category, range, cached, query.people);
      applyStoredPrices(vacancy, cached);
      vacancy.stale = cached.some((entry) => !isFresh(entry));
      results.push(vacancy);
      if (vacancy.stale || vacancy.rooms.some((room) => !room.prices)) refreshLater.push(forest);
      return;
    }

    // 2. Otherwise ask foresttrip, within this request's time budget.
    if (deadline - Date.now() < MIN_TIME_PER_FOREST_MS) {
      failures.push({ forestId: forest.id, forestName: forest.name, reason: "time_budget" });
      refreshLater.push(forest);
      return;
    }
    try {
      const entries = await beforeDeadline(fetchAndStoreMonths(source, cache, forest.id, categoryCode, months, deadline), deadline);
      const vacancy = buildForestVacancy(forest, category, range, entries, query.people);
      // Prices are optional: whatever is known by the deadline is shown, the rest is filled in later.
      await beforeDeadline(priceAndStore(source, cache, forest, category, categoryCode, range, entries), deadline).catch(() => {
        refreshLater.push(forest);
      });
      applyStoredPrices(vacancy, entries);
      results.push(vacancy);
    } catch (error) {
      const reason = error instanceof VacancyError ? error.reason : "upstream_error";
      failures.push({ forestId: forest.id, forestName: forest.name, reason });
      if (reason === "time_budget" || reason === "queue_timeout") refreshLater.push(forest);
    }
  });

  if (refreshLater.length > 0 && deps.schedule) {
    deps.schedule(() => refreshInBackground(source, cache, refreshLater, category, categoryCode, range));
  }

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
  monthData: CachedMonth[],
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
    photo: getForestInfo(forest.id)?.photo ?? null,
  };
}

/** Every month of the range from the cache, or null when any month is missing or too old. */
async function readCachedMonths(cache: VacancyCache, forestId: string, categoryCode: string, months: string[]) {
  const entries: CachedMonth[] = [];
  for (const month of months) {
    const entry = await cache.get(cacheKey(forestId, categoryCode, month));
    if (!entry) return null;
    entries.push(entry);
  }
  return entries;
}

/** Every month of the range from a batch read, or null when any month is missing. */
function pickMonths(found: Map<string, CachedMonth>, forestId: string, categoryCode: string, months: string[]) {
  const entries = months.map((month) => found.get(cacheKey(forestId, categoryCode, month)));
  return entries.every((entry): entry is CachedMonth => Boolean(entry)) ? entries : null;
}

/** foresttrip fetches in progress, shared by a live search and the background refresh of the same forest. */
const inFlight = new Map<string, Promise<CachedMonth[]>>();

/**
 * Fetches the months from foresttrip and stores them, keeping prices learned
 * earlier. Concurrent calls for the same forest-months share one fetch.
 */
function fetchAndStoreMonths(
  source: AvailabilitySource,
  cache: VacancyCache,
  forestId: string,
  categoryCode: "01" | "02",
  months: string[],
  deadline?: number,
): Promise<CachedMonth[]> {
  const key = `${forestId}:${categoryCode}:${months.join(",")}`;
  const running = inFlight.get(key);
  if (running) return running;
  const work = (async () => {
    const entries: CachedMonth[] = [];
    for (const month of months) {
      const monthKey = cacheKey(forestId, categoryCode, month);
      const previous = await cache.get(monthKey);
      const value = await source.fetchMonth(forestId, categoryCode, month, { deadline });
      const entry: CachedMonth = { value, fetchedAt: new Date().toISOString(), prices: previous?.prices };
      await cache.set(monthKey, entry);
      entries.push(entry);
    }
    return entries;
  })().finally(() => inFlight.delete(key));
  inFlight.set(key, work);
  return work;
}

/** Looks up prices for every open room in the range (any headcount) and stores them with the months. */
async function priceAndStore(
  source: AvailabilitySource,
  cache: VacancyCache,
  forest: Forest,
  category: ForestVacancy["category"],
  categoryCode: "01" | "02",
  range: VacancyQuery["range"],
  entries: CachedMonth[],
) {
  if (!source.fetchPrices) return;
  const book = mergeBooks(entries.map((entry) => entry.prices));
  const before = JSON.stringify(book);
  await attachPrices(buildForestVacancy(forest, category, range, entries), source, book);
  if (JSON.stringify(book) === before) return;
  // `entries` follow the order of the range's months.
  const months = monthsInRange(range);
  for (const [i, entry] of entries.entries()) {
    entry.prices = pricesInMonth(book, months[i]);
    await cache.set(cacheKey(forest.id, categoryCode, months[i]), entry);
  }
}

/** After the response: fetch stale or unfinished forests again, one at a time, so the next search is instant. */
async function refreshInBackground(
  source: AvailabilitySource,
  cache: VacancyCache,
  forests: Forest[],
  category: ForestVacancy["category"],
  categoryCode: "01" | "02",
  range: VacancyQuery["range"],
) {
  const months = monthsInRange(range);
  for (const forest of forests) {
    try {
      // Fresh months only lack prices; anything older is fetched again.
      const cached = await readCachedMonths(cache, forest.id, categoryCode, months);
      const entries = cached?.every((entry) => isFresh(entry))
        ? cached
        : await fetchAndStoreMonths(source, cache, forest.id, categoryCode, months);
      await priceAndStore(source, cache, forest, category, categoryCode, range, entries);
    } catch {
      // Best effort: the next search tries again.
    }
  }
}

function mergeBooks(books: Array<PriceBook | undefined>): PriceBook {
  const merged: PriceBook = {};
  for (const book of books) {
    for (const [goodsId, prices] of Object.entries(book ?? {})) merged[goodsId] = { ...merged[goodsId], ...prices };
  }
  return merged;
}

/** The part of `book` for one month (YYYYMM). */
function pricesInMonth(book: PriceBook, yyyymm: string): PriceBook {
  const prefix = `${yyyymm.slice(0, 4)}-${yyyymm.slice(4, 6)}-`;
  const result: PriceBook = {};
  for (const [goodsId, prices] of Object.entries(book)) {
    const inMonth = Object.entries(prices).filter(([date]) => date.startsWith(prefix));
    if (inMonth.length > 0) result[goodsId] = Object.fromEntries(inMonth);
  }
  return result;
}

/** Puts stored prices on the rooms shown, limited to the requested nights. */
export function applyStoredPrices(vacancy: ForestVacancy, entries: CachedMonth[]) {
  const book = mergeBooks(entries.map((entry) => entry.prices));
  for (const room of vacancy.rooms) {
    const known = Object.entries(book[room.goodsId] ?? {}).filter(([date]) => date in room.days);
    if (known.length > 0) room.prices = Object.fromEntries(known);
  }
}

/**
 * Adds nightly prices to the rooms shown and records them in `book`. Rooms of the
 * same kind, capacity and area share a price at foresttrip, so one room per group
 * is asked, in chunks of at most three nights; nights already in `book` are not
 * asked again. A failed lookup only leaves prices out.
 */
export async function attachPrices(vacancy: ForestVacancy, source: AvailabilitySource, book: PriceBook) {
  if (!source.fetchPrices || vacancy.rooms.length === 0) return;
  const dates = Object.keys(vacancy.rooms[0].days).sort();
  const groups = new Map<string, RoomAvailability[]>();
  for (const room of vacancy.rooms) {
    const key = `${room.kind}|${room.capacity ?? ""}|${room.area ?? ""}`;
    groups.set(key, [...(groups.get(key) ?? []), room]);
  }

  for (const rooms of groups.values()) {
    const representative = rooms[0];
    const prices: Record<string, number> = {};
    for (const date of dates) {
      const known = rooms.map((room) => book[room.goodsId]?.[date]).find((p) => p !== undefined);
      if (known !== undefined) prices[date] = known;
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
        }
      } catch {
        // Prices are extra information; keep the vacancy result.
      }
    }
    if (Object.keys(prices).length === 0) continue;
    for (const room of rooms) {
      room.prices = prices;
      book[room.goodsId] = { ...book[room.goodsId], ...prices };
    }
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
