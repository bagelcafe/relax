import { describe, expect, it } from "vitest";

import { MemoryVacancyCache } from "./cache";
import { VacancyError, type AvailabilitySource, type MonthAvailability } from "./foresttrip-client";
import { MAX_FORESTS_PER_QUERY, searchVacancy } from "./service";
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
