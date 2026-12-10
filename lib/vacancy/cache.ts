import type { MonthAvailability } from "./foresttrip-client";

export type CachedMonth = { value: MonthAvailability; fetchedAt: string };

export interface VacancyCache {
  get(key: string): Promise<CachedMonth | null>;
  set(key: string, entry: CachedMonth): Promise<void>;
}

export const VACANCY_CACHE_TTL_MS = 5 * 60 * 1000;

export function cacheKey(forestId: string, categoryCode: string, yyyymm: string) {
  return `${forestId}:${categoryCode}:${yyyymm}`;
}

export function isFresh(entry: CachedMonth, now = Date.now()) {
  return now - Date.parse(entry.fetchedAt) < VACANCY_CACHE_TTL_MS;
}

/** Room prices change rarely, so they are kept for a day. */
export const PRICE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

/** Per-instance cache of nightly prices keyed by `${forestId}:${goodsId}:${date}`. */
export class MemoryPriceCache {
  private store = new Map<string, { price: number; at: number }>();

  constructor(private readonly now: () => number = Date.now) {}

  get(key: string): number | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (this.now() - entry.at >= PRICE_CACHE_TTL_MS) {
      this.store.delete(key);
      return null;
    }
    return entry.price;
  }

  set(key: string, price: number) {
    this.store.set(key, { price, at: this.now() });
  }
}

/** Per-instance cache. Supabase-backed cache shares results across serverless instances. */
export class MemoryVacancyCache implements VacancyCache {
  private store = new Map<string, CachedMonth>();

  async get(key: string) {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (!isFresh(entry)) {
      this.store.delete(key);
      return null;
    }
    return entry;
  }

  async set(key: string, entry: CachedMonth) {
    this.store.set(key, entry);
  }
}
