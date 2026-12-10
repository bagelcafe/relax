import { foresttripCredentials } from "@/lib/env";
import { getSupabase } from "@/lib/supabase/server";

import { MemoryVacancyCache, type VacancyCache } from "./cache";
import { ForesttripClient } from "./foresttrip-client";
import { searchVacancy, type VacancyDeps } from "./service";
import { SupabaseVacancyCache } from "./supabase-cache";
import type { VacancyQuery } from "./types";

let deps: VacancyDeps | null = null;

/** Server-wide singletons: one logged-in foresttrip session and one cache per instance. */
function getDeps(): VacancyDeps {
  if (deps) return deps;
  const credentials = foresttripCredentials();
  const supabase = getSupabase();
  const cache: VacancyCache = supabase ? new SupabaseVacancyCache(supabase) : new MemoryVacancyCache();
  deps = { source: credentials ? new ForesttripClient(credentials) : null, cache };
  return deps;
}

export function findVacancy(query: VacancyQuery) {
  return searchVacancy(query, getDeps());
}

export type * from "./types";
