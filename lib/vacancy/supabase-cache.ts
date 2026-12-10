import type { SupabaseClient } from "@supabase/supabase-js";

import { isUsable, type CachedMonth, type PriceBook, type VacancyCache } from "./cache";
import type { MonthAvailability } from "./foresttrip-client";

/** Stored JSON: the forest-month with its learned prices alongside, so no schema change is needed. */
type Payload = MonthAvailability & { prices?: PriceBook };

/** Shares foresttrip results across serverless instances via the `vacancy_cache` table. */
export class SupabaseVacancyCache implements VacancyCache {
  constructor(private readonly supabase: SupabaseClient) {}

  async get(key: string): Promise<CachedMonth | null> {
    const { data, error } = await this.supabase
      .from("vacancy_cache")
      .select("payload, fetched_at")
      .eq("cache_key", key)
      .maybeSingle();
    if (error || !data) return null;
    const { prices, ...value } = data.payload as Payload;
    const entry: CachedMonth = { value, fetchedAt: data.fetched_at, prices };
    return isUsable(entry) ? entry : null;
  }

  /** One query for a whole region instead of one per forest-month. */
  async getMany(keys: string[]): Promise<Map<string, CachedMonth>> {
    const found = new Map<string, CachedMonth>();
    if (keys.length === 0) return found;
    const { data, error } = await this.supabase.from("vacancy_cache").select("cache_key, payload, fetched_at").in("cache_key", keys);
    if (error || !data) return found;
    for (const row of data) {
      const { prices, ...value } = row.payload as Payload;
      const entry: CachedMonth = { value, fetchedAt: row.fetched_at, prices };
      if (isUsable(entry)) found.set(row.cache_key, entry);
    }
    return found;
  }

  async set(key: string, entry: CachedMonth): Promise<void> {
    // Cache writes are best effort; a failure must not break the search.
    const payload: Payload = { ...entry.value, ...(entry.prices ? { prices: entry.prices } : {}) };
    await this.supabase.from("vacancy_cache").upsert({ cache_key: key, payload, fetched_at: entry.fetchedAt });
  }
}
