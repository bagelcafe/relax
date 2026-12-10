import type { SupabaseClient } from "@supabase/supabase-js";

import { isFresh, type CachedMonth, type VacancyCache } from "./cache";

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
    const entry = { value: data.payload, fetchedAt: data.fetched_at } as CachedMonth;
    return isFresh(entry) ? entry : null;
  }

  async set(key: string, entry: CachedMonth): Promise<void> {
    // Cache writes are best effort; a failure must not break the search.
    await this.supabase
      .from("vacancy_cache")
      .upsert({ cache_key: key, payload: entry.value, fetched_at: entry.fetchedAt });
  }
}
