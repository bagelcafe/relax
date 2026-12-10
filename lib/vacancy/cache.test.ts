import { describe, expect, it } from "vitest";

import { LayeredVacancyCache, MemoryVacancyCache, type CachedMonth, type VacancyCache } from "./cache";

class CountingCache extends MemoryVacancyCache {
  reads = 0;
  async get(key: string) {
    this.reads += 1;
    return super.get(key);
  }
}

const entry = (): CachedMonth => ({ value: { rooms: [], rows: [] }, fetchedAt: new Date().toISOString() });

describe("LayeredVacancyCache", () => {
  it("answers repeat reads from memory and only asks the shared store once", async () => {
    const shared = new CountingCache();
    await shared.set("k", entry());
    const cache: VacancyCache = new LayeredVacancyCache(new MemoryVacancyCache(), shared);

    expect(await cache.get("k")).not.toBeNull();
    expect(await cache.getMany!(["k"])).toHaveProperty("size", 1);
    expect(shared.reads).toBe(1);
  });

  it("writes to both layers", async () => {
    const memory = new MemoryVacancyCache();
    const shared = new MemoryVacancyCache();
    await new LayeredVacancyCache(memory, shared).set("k", entry());
    expect(await memory.get("k")).not.toBeNull();
    expect(await shared.get("k")).not.toBeNull();
  });
});
