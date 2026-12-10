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
