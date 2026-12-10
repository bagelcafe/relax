import { describe, expect, it } from "vitest";

import { getForest } from "@/lib/forests/catalog";

import { MemoryVacancyCache, type PriceBook } from "./cache";
import { VacancyError, type AvailabilitySource, type MonthAvailability, type NightPrice } from "./foresttrip-client";
import { attachPrices, MAX_FORESTS_PER_QUERY, searchVacancy, selectForests } from "./service";
import type { ForestVacancy, RoomAvailability } from "./types";
import type { ForesttripAvailRow } from "./status";

const NOW = () => new Date("2026-12-10T03:00:00Z"); // Thursday in Seoul

function row(goodsId: string, useDt: string, overrides: Partial<ForesttripAvailRow> = {}): ForesttripAvailRow {
  return {
    insttId: "0111",
    goodsId,
    goodsNm: goodsId === "A" ? "고라니" : "박달나무",
    goodsClsscNm: "숲속의집",
    useDt,
    rsrvtAvail: "Y",
    rsrvtCnt: 0,
    wtngCnt: 0,
    goodsMxmmWtngCnt: 3,
    mxmmAccptCnt: goodsId === "A" ? "5" : "4",
    ...overrides,
  };
}

class FakeSource implements AvailabilitySource {
  calls: string[] = [];
  constructor(private readonly data: Record<string, MonthAvailability | Error>) {}
  async fetchMonth(forestId: string, categoryCode: "01" | "02", yyyymm: string) {
    this.calls.push(`${forestId}:${categoryCode}:${yyyymm}`);
    const value = this.data[forestId] ?? { rooms: [], rows: [] };
    if (value instanceof Error) throw value;
    return value;
  }
}

const daegwallyeong: MonthAvailability = {
  rooms: [],
  rows: [
    row("A", "20261210", { rsrvtCnt: 1 }),
    row("A", "20261211"),
    row("A", "20261212"),
    row("B", "20261210"),
    row("B", "20261211", { rsrvtCnt: 1, wtngCnt: 3 }),
    row("B", "20261220"), // outside the requested range
  ],
};

describe("searchVacancy", () => {
  it("returns rooms and nights that are actually available in the range", async () => {
    const result = await searchVacancy(
      { range: { start: "2026-12-10", end: "2026-12-13" }, forestIds: ["0111"] },
      { source: new FakeSource({ "0111": daegwallyeong }), cache: new MemoryVacancyCache(), now: NOW },
    );

    expect(result.failures).toEqual([]);
    const [forest] = result.forests;
    expect(forest.forestName).toBe("대관령자연휴양림");
    expect(forest.availableDates).toEqual(["2026-12-10", "2026-12-11", "2026-12-12"]);
    expect(forest.rooms.map((r) => r.name)).toEqual(["고라니", "박달나무"]);
    expect(forest.rooms[1].days).toEqual({ "2026-12-10": "available", "2026-12-11": "full" });
  });

  it("filters rooms by capacity", async () => {
    const result = await searchVacancy(
      { range: { start: "2026-12-10", end: "2026-12-13" }, forestIds: ["0111"], people: 5 },
      { source: new FakeSource({ "0111": daegwallyeong }), cache: new MemoryVacancyCache(), now: NOW },
    );
    expect(result.forests[0].rooms.map((r) => r.name)).toEqual(["고라니"]);
    expect(result.forests[0].availableDates).toEqual(["2026-12-11", "2026-12-12"]);
  });

  it("reuses cached months instead of calling foresttrip again", async () => {
    const source = new FakeSource({ "0111": daegwallyeong });
    const deps = { source, cache: new MemoryVacancyCache(), now: NOW };
    const query = { range: { start: "2026-12-10", end: "2026-12-13" }, forestIds: ["0111"] };
    await searchVacancy(query, deps);
    await searchVacancy(query, deps);
    expect(source.calls).toEqual(["0111:01:202612"]);
  });

  it("reports why a forest could not be checked", async () => {
    const result = await searchVacancy(
      { range: { start: "2026-12-10", end: "2026-12-13" }, forestIds: ["0111", "0102"] },
      {
        source: new FakeSource({ "0111": daegwallyeong, "0102": new VacancyError("netfunnel_required") }),
        cache: new MemoryVacancyCache(),
        now: NOW,
      },
    );
    expect(result.forests).toHaveLength(1);
    expect(result.failures).toEqual([{ forestId: "0102", forestName: "용대자연휴양림", reason: "netfunnel_required" }]);
  });

  it("limits how many forests one query checks", async () => {
    const source = new FakeSource({});
    const result = await searchVacancy(
      { range: { start: "2026-12-10", end: "2026-12-10" }, sido: "2" },
      { source, cache: new MemoryVacancyCache(), now: NOW },
    );
    expect(source.calls).toHaveLength(MAX_FORESTS_PER_QUERY);
    expect(result.truncated).toBe(31 - MAX_FORESTS_PER_QUERY);
  });

  it("checks only this month: cuts a range at month end and refuses next month", async () => {
    const source = new FakeSource({});
    const crossing = await searchVacancy(
      { range: { start: "2026-12-28", end: "2027-01-03" }, forestIds: ["0111"] },
      { source, cache: new MemoryVacancyCache(), now: NOW },
    );
    expect(crossing.query.range).toEqual({ start: "2026-12-28", end: "2026-12-31" });
    expect(source.calls).toEqual(["0111:01:202612"]);

    const nextMonth = await searchVacancy(
      { range: { start: "2027-01-05", end: "2027-01-06" }, forestIds: ["0111"] },
      { source, cache: new MemoryVacancyCache(), now: NOW },
    );
    expect(nextMonth.failures[0].reason).toBe("out_of_window");
    expect(source.calls).toHaveLength(1);
  });

  it("does not query foresttrip without credentials", async () => {
    const source = new FakeSource({});

    const unconfigured = await searchVacancy(
      { range: { start: "2026-12-10", end: "2026-12-11" }, forestIds: ["0111"] },
      { source: null, cache: new MemoryVacancyCache(), now: NOW },
    );
    expect(unconfigured.failures[0].reason).toBe("not_configured");
    expect(source.calls).toEqual([]);
  });
});

describe("national forests first", () => {
  it("puts every national forest of a region inside the per-query cap", () => {
    const gyeonggi = selectForests({ range: { start: "2026-12-11", end: "2026-12-12" }, sido: "1" });
    const firstTen = gyeonggi.slice(0, MAX_FORESTS_PER_QUERY);
    const national = gyeonggi.filter((f) => f.type === "national");

    expect(national.length).toBeGreaterThan(0);
    expect(firstTen.slice(0, national.length).every((f) => f.type === "national")).toBe(true);
    expect(gyeonggi.findIndex((f) => f.type === "private")).toBeGreaterThan(gyeonggi.findLastIndex((f) => f.type === "public"));
  });

  it("lists national results before public ones even when the public forest has more open nights", async () => {
    const publicId = selectForests({ range: { start: "2026-12-11", end: "2026-12-12" }, sido: "1" }).find((f) => f.type === "public")!.id;
    const open = (insttId: string, days: string[]): MonthAvailability => ({
      rooms: [],
      rows: days.map((d) => row("A", d, { insttId })),
    });
    const result = await searchVacancy(
      { range: { start: "2026-12-11", end: "2026-12-12" }, forestIds: [publicId, "0101"] },
      {
        source: new FakeSource({ [publicId]: open(publicId, ["20261211", "20261212"]), "0101": open("0101", ["20261211"]) }),
        cache: new MemoryVacancyCache(),
        now: NOW,
      },
    );
    expect(result.forests.map((f) => getForest(f.forestId)?.type)).toEqual(["national", "public"]);
  });
});

describe("attachPrices", () => {
  const room = (goodsId: string, kind = "숲속의집", capacity = 5): RoomAvailability => ({
    goodsId,
    name: goodsId,
    kind,
    capacity,
    area: "31㎡",
    petFriendly: false,
    days: { "2026-12-11": "available", "2026-12-12": "waitlist" },
  });
  const vacancy = (rooms: RoomAvailability[]): ForestVacancy => ({
    forestId: "0101",
    forestName: "유명산자연휴양림",
    forestType: "national",
    city: "가평군",
    sido: "1",
    category: "lodging",
    rooms,
    availableDates: ["2026-12-11"],
    fetchedAt: "2026-12-10T03:00:00Z",
  });

  class PriceSource implements AvailabilitySource {
    calls: string[] = [];
    async fetchMonth(): Promise<MonthAvailability> {
      return { rooms: [], rows: [] };
    }
    async fetchPrices(_forestId: string, goodsId: string, start: string, nights: number): Promise<NightPrice[]> {
      this.calls.push(`${goodsId}:${start}:${nights}`);
      const price = goodsId === "B" ? 98000 : 106000;
      return Array.from({ length: nights }, (_, i) => ({ date: `2026-12-${11 + i}`, price }));
    }
  }

  it("asks once per room group for the whole stay and shares the answer within the group", async () => {
    const source = new PriceSource();
    const v = vacancy([room("A"), room("A2"), room("B", "휴양관", 4)]);
    const book: PriceBook = {};
    await attachPrices(v, source, book);

    expect(source.calls).toEqual(["A:2026-12-11:2", "B:2026-12-11:2"]);
    expect(v.rooms.map((r) => r.prices?.["2026-12-11"])).toEqual([106000, 106000, 98000]);
    expect(book.A2).toEqual({ "2026-12-11": 106000, "2026-12-12": 106000 });
  });

  it("does not ask again for nights already in the price book", async () => {
    const source = new PriceSource();
    const book: PriceBook = {};
    await attachPrices(vacancy([room("A")]), source, book);
    await attachPrices(vacancy([room("A")]), source, book);
    expect(source.calls).toHaveLength(1);
  });

  it("keeps the result without prices when the lookup fails", async () => {
    const failing = new PriceSource();
    failing.fetchPrices = async () => {
      throw new Error("down");
    };
    const v = vacancy([room("A")]);
    await attachPrices(v, failing, {});
    expect(v.rooms[0].prices).toBeUndefined();
  });
});

describe("search time budget", () => {
  class SlowSource implements AvailabilitySource {
    constructor(private readonly delays: Record<string, number>) {}
    async fetchMonth(forestId: string): Promise<MonthAvailability> {
      await new Promise((resolve) => setTimeout(resolve, this.delays[forestId] ?? 0));
      return { rooms: [], rows: [row("A", "20261211", { insttId: forestId })] };
    }
  }

  it("returns the forests checked in time and reports the rest as time_budget", async () => {
    const result = await searchVacancy(
      { range: { start: "2026-12-11", end: "2026-12-11" }, forestIds: ["0111", "0102"] },
      { source: new SlowSource({ "0111": 0, "0102": 10_000 }), cache: new MemoryVacancyCache(), now: NOW, budgetMs: 4_000 },
    );
    expect(result.forests.map((f) => f.forestId)).toEqual(["0111"]);
    expect(result.failures).toEqual([{ forestId: "0102", forestName: "용대자연휴양림", reason: "time_budget" }]);
  }, 10_000);

  it("does not start a forest when too little time is left", async () => {
    const source = new FakeSource({});
    const result = await searchVacancy(
      { range: { start: "2026-12-11", end: "2026-12-11" }, forestIds: ["0111"] },
      { source, cache: new MemoryVacancyCache(), now: NOW, budgetMs: 1_000 },
    );
    expect(source.calls).toEqual([]);
    expect(result.failures[0].reason).toBe("time_budget");
  });
});

describe("answering from the cache", () => {
  const RANGE = { start: "2026-12-11", end: "2026-12-12" };
  const month = (insttId: string): MonthAvailability => ({
    rooms: [],
    rows: [row("A", "20261211", { insttId }), row("A", "20261212", { insttId })],
  });

  class PricedSource extends FakeSource {
    priceCalls = 0;
    async fetchPrices(_forestId: string, _goodsId: string, start: string, nights: number): Promise<NightPrice[]> {
      this.priceCalls += 1;
      return Array.from({ length: nights }, (_, i) => ({ date: start.replace(/\d+$/, (d) => String(Number(d) + i)), price: 58000 }));
    }
  }

  it("answers a stale region at once and refreshes it after the response", async () => {
    const cache = new MemoryVacancyCache();
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    await cache.set("0111:01:202612", { value: month("0111"), fetchedAt: oneHourAgo, prices: { A: { "2026-12-11": 58000, "2026-12-12": 106000 } } });
    const source = new PricedSource({ "0111": month("0111") });
    const scheduled: Array<() => Promise<void>> = [];

    const result = await searchVacancy(
      { range: RANGE, forestIds: ["0111"] },
      { source, cache, now: NOW, schedule: (task) => scheduled.push(task) },
    );

    expect(source.calls).toEqual([]); // nothing asked before answering
    expect(result.forests[0].stale).toBe(true);
    expect(result.forests[0].rooms[0].prices).toEqual({ "2026-12-11": 58000, "2026-12-12": 106000 });
    expect(scheduled).toHaveLength(1);

    await scheduled[0]();
    expect(source.calls).toEqual(["0111:01:202612"]);
    const refreshed = await cache.get("0111:01:202612");
    expect(Date.now() - Date.parse(refreshed!.fetchedAt)).toBeLessThan(5_000);
    expect(refreshed!.prices?.A).toBeDefined(); // prices are kept across the refresh
  });

  it("keeps fetching forests cut off by the time budget after the response", async () => {
    const cache = new MemoryVacancyCache();
    const source = new PricedSource({});
    const scheduled: Array<() => Promise<void>> = [];

    const result = await searchVacancy(
      { range: RANGE, forestIds: ["0111"] },
      { source, cache, now: NOW, budgetMs: 1_000, schedule: (task) => scheduled.push(task) },
    );
    expect(result.failures[0].reason).toBe("time_budget");

    await scheduled[0]();
    const next = await searchVacancy({ range: RANGE, forestIds: ["0111"] }, { source, cache, now: NOW, budgetMs: 1_000 });
    expect(next.failures).toEqual([]);
    expect(next.forests[0].forestId).toBe("0111");
  });

  it("stores prices with the month so a later search needs no price lookups", async () => {
    const cache = new MemoryVacancyCache();
    const source = new PricedSource({ "0111": month("0111") });
    await searchVacancy({ range: RANGE, forestIds: ["0111"] }, { source, cache, now: NOW });
    const lookups = source.priceCalls;

    const again = await searchVacancy({ range: RANGE, forestIds: ["0111"] }, { source, cache, now: NOW });
    expect(source.priceCalls).toBe(lookups);
    expect(again.forests[0].rooms[0].prices?.["2026-12-11"]).toBe(58000);
    expect(again.forests[0].stale).toBe(false);
  });
});

describe("background price fill", () => {
  it("only looks up prices for fresh months that lack them", async () => {
    const cache = new MemoryVacancyCache();
    const month: MonthAvailability = { rooms: [], rows: [row("A", "20261211")] };
    await cache.set("0111:01:202612", { value: month, fetchedAt: new Date().toISOString() });
    let priceCalls = 0;
    const source = new (class extends FakeSource {
      async fetchPrices(): Promise<NightPrice[]> {
        priceCalls += 1;
        return [{ date: "2026-12-11", price: 58000 }];
      }
    })({});
    const scheduled: Array<() => Promise<void>> = [];

    await searchVacancy(
      { range: { start: "2026-12-11", end: "2026-12-11" }, forestIds: ["0111"] },
      { source, cache, now: NOW, schedule: (task) => scheduled.push(task) },
    );
    await scheduled[0]();

    expect(source.calls).toEqual([]);
    expect(priceCalls).toBe(1);
    expect((await cache.get("0111:01:202612"))?.prices).toEqual({ A: { "2026-12-11": 58000 } });
  });
});
