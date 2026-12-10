import { foresttripCredentials } from "@/lib/env";
import { getSupabase } from "@/lib/supabase/server";

import { MemoryPriceCache, MemoryVacancyCache, type VacancyCache } from "./cache";
import { ForesttripClient } from "./foresttrip-client";
import { searchVacancy, type VacancyDeps } from "./service";
import { SupabaseVacancyCache } from "./supabase-cache";
import type { VacancyQuery } from "./types";

let deps: VacancyDeps | null = null;

/**
 * Server-wide singletons: one logged-in foresttrip session and one cache per instance.
 * A missing account is not memoized, so adding it to .env takes effect without a restart.
 */
function getDeps(): VacancyDeps {
  if (deps?.source) return deps;
  const credentials = foresttripCredentials();
  const supabase = getSupabase();
  const cache: VacancyCache = deps?.cache ?? (supabase ? new SupabaseVacancyCache(supabase) : new MemoryVacancyCache());
  const priceCache = deps?.priceCache ?? new MemoryPriceCache();
  deps = { source: credentials ? new ForesttripClient(credentials) : null, cache, priceCache };
  return deps;
}

/** `budgetMs`: time the search may spend on foresttrip (default DEFAULT_SEARCH_BUDGET_MS). */
export function findVacancy(query: VacancyQuery, options: { budgetMs?: number } = {}) {
  return searchVacancy(query, { ...getDeps(), ...options });
}

export type * from "./types";
