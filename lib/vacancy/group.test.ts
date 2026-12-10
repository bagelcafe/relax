import { describe, expect, it } from "vitest";

import { groupRooms, priceRange, sortForests } from "./group";
import type { ForestVacancy, RoomAvailability } from "./types";

const dates = ["2026-12-12", "2026-12-13"];

function room(over: Partial<RoomAvailability> & { goodsId: string }): RoomAvailability {
  return {
    name: over.goodsId,
    kind: "숲속의집",
    capacity: 4,
    area: "33㎡",
    petFriendly: false,
    days: { "2026-12-12": "available", "2026-12-13": "full" },
    ...over,
  };
}

describe("groupRooms", () => {
  it("puts rooms of the same kind and size in one group and counts open rooms per night", () => {
    const groups = groupRooms(
      [
        room({ goodsId: "a" }),
        room({ goodsId: "b", days: { "2026-12-12": "available", "2026-12-13": "waitlist" } }),
        room({ goodsId: "c", kind: "휴양관" }),
      ],
      dates,
    );
    expect(groups).toHaveLength(2);
    const house = groups.find((g) => g.kind === "숲속의집")!;
    expect(house.rooms.map((r) => r.goodsId)).toEqual(["a", "b"]);
    expect(house.nights["2026-12-12"]).toEqual({ open: 2, status: "available" });
    // No room open: the most hopeful status wins.
    expect(house.nights["2026-12-13"]).toEqual({ open: 0, status: "waitlist" });
  });

  it("keeps different capacities and pet policies apart", () => {
    const groups = groupRooms([room({ goodsId: "a" }), room({ goodsId: "b", capacity: 6 }), room({ goodsId: "c", petFriendly: true })], dates);
    expect(groups).toHaveLength(3);
  });

  it("orders groups by lowest price, unpriced last", () => {
    const groups = groupRooms(
      [
        room({ goodsId: "a", kind: "A" }),
        room({ goodsId: "b", kind: "B", prices: { "2026-12-12": 90000 } }),
        room({ goodsId: "c", kind: "C", prices: { "2026-12-12": 50000 } }),
      ],
      dates,
    );
    expect(groups.map((g) => g.kind)).toEqual(["C", "B", "A"]);
  });
});

describe("priceRange", () => {
  it("spans every room and night in range", () => {
    expect(
      priceRange([room({ goodsId: "a", prices: { "2026-12-12": 70000, "2026-12-20": 10 } }), room({ goodsId: "b", prices: { "2026-12-13": 106000 } })], dates),
    ).toEqual({ min: 70000, max: 106000 });
    expect(priceRange([room({ goodsId: "a" })], dates)).toBeNull();
  });
});

describe("sortForests", () => {
  const forest = (id: string, price: number | null, nights: number): ForestVacancy => ({
    forestId: id,
    forestName: id,
    forestType: "national",
    city: "",
    sido: "1",
    category: "lodging",
    rooms: [room({ goodsId: id, prices: price === null ? undefined : { "2026-12-12": price } })],
    availableDates: dates.slice(0, nights),
    fetchedAt: "2026-12-10T00:00:00Z",
  });
  const list = [forest("x", 90000, 1), forest("y", null, 2), forest("z", 50000, 1)];

  it("keeps server order for national", () => {
    expect(sortForests(list, "national", dates).map((f) => f.forestId)).toEqual(["x", "y", "z"]);
  });
  it("sorts by lowest price, unpriced last", () => {
    expect(sortForests(list, "price", dates).map((f) => f.forestId)).toEqual(["z", "x", "y"]);
  });
  it("sorts by open nights, then price", () => {
    expect(sortForests(list, "nights", dates).map((f) => f.forestId)).toEqual(["y", "z", "x"]);
  });
});
