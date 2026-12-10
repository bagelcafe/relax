import type { MonthAvailability } from "./foresttrip-client";

/** Nightly prices by room and stay date: `{ [goodsId]: { "2026-12-12": 106000 } }`. */
export type PriceBook = Record<string, Record<string, number>>;

/** One forest-month from foresttrip, plus the nightly prices learned for it so far. */
export type CachedMonth = { value: MonthAvailability; fetchedAt: string; prices?: PriceBook };

export interface VacancyCache {
  /** The stored entry if it is younger than MAX_STALE_MS, fresh or not. */
  get(key: string): Promise<CachedMonth | null>;
  set(key: string, entry: CachedMonth): Promise<void>;
  /** Optional batch read: usable entries for the keys that have one. */
  getMany?(keys: string[]): Promise<Map<string, CachedMonth>>;
}

/** Younger than this, an entry is shown as current and not refreshed. */
export const VACANCY_CACHE_TTL_MS = 5 * 60 * 1000;
/**
 * Up to this age a stored region is answered at once and refreshed in the background
 * after the response. Older entries are fetched again before answering.
 */
export const MAX_STALE_MS = 6 * 60 * 60 * 1000;

export function cacheKey(forestId: string, categoryCode: string, yyyymm: string) {
  return `${forestId}:${categoryCode}:${yyyymm}`;
}

export function isFresh(entry: CachedMonth, now = Date.now()) {
  return now - Date.parse(entry.fetchedAt) < VACANCY_CACHE_TTL_MS;
}

export function isUsable(entry: CachedMonth, now = Date.now()) {
  return now - Date.parse(entry.fetchedAt) < MAX_STALE_MS;
}

/** Per-instance cache. Supabase-backed cache shares results across serverless instances. */
export class MemoryVacancyCache implements VacancyCache {
  private store = new Map<string, CachedMonth>();

  async get(key: string) {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (!isUsable(entry)) {
      this.store.delete(key);
      return null;
    }
    return entry;
  }

  async set(key: string, entry: CachedMonth) {
    this.store.set(key, entry);
  }
}

/**
 * Memory in front of a shared cache: repeat searches on a warm server skip the
 * network round trip, and other servers still find results in the shared store.
 */
export class LayeredVacancyCache implements VacancyCache {
  constructor(
    private readonly memory: VacancyCache,
    private readonly shared: VacancyCache,
  ) {}

  async get(key: string) {
    const local = await this.memory.get(key);
    if (local) return local;
    const remote = await this.shared.get(key);
    if (remote) await this.memory.set(key, remote);
    return remote;
  }

  async getMany(keys: string[]) {
    const found = new Map<string, CachedMonth>();
    const missing: string[] = [];
    for (const key of keys) {
      const local = await this.memory.get(key);
      if (local) found.set(key, local);
      else missing.push(key);
    }
    if (missing.length === 0) return found;
    const remote = this.shared.getMany
      ? await this.shared.getMany(missing)
      : new Map((await Promise.all(missing.map(async (key) => [key, await this.shared.get(key)] as const))).filter(
          (pair): pair is [string, CachedMonth] => pair[1] !== null,
        ));
    for (const [key, entry] of remote) {
      found.set(key, entry);
      await this.memory.set(key, entry);
    }
    return found;
  }

  async set(key: string, entry: CachedMonth) {
    await this.memory.set(key, entry);
    await this.shared.set(key, entry);
  }
}
