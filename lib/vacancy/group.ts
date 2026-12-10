import type { DayStatus, ForestVacancy, RoomAvailability } from "./types";

/** Rooms of the same kind, size and pet policy, shown as one row with a per-night count. */
export type RoomGroup = {
  key: string;
  kind: string;
  capacity: number | null;
  area: string | null;
  petFriendly: boolean;
  rooms: RoomAvailability[];
  /** Per night: how many rooms in the group are open, and the status to show when none is. */
  nights: Record<string, { open: number; status: DayStatus }>;
  /** Lowest and highest known nightly price over the requested nights. */
  price: { min: number; max: number } | null;
};

/** When no room in a group is open, the most hopeful status among them is shown. */
const FALLBACK_ORDER: DayStatus[] = ["waitlist", "priority", "lottery", "full", "closed", "unknown"];

export function priceRange(rooms: RoomAvailability[], dates: string[]): { min: number; max: number } | null {
  const values = rooms.flatMap((room) => dates.map((d) => room.prices?.[d])).filter((p): p is number => typeof p === "number");
  return values.length === 0 ? null : { min: Math.min(...values), max: Math.max(...values) };
}

/** Groups rooms by kind, capacity, area and pet policy; cheapest group first, then smaller rooms. */
export function groupRooms(rooms: RoomAvailability[], dates: string[]): RoomGroup[] {
  const byKey = new Map<string, RoomAvailability[]>();
  for (const room of rooms) {
    const key = [room.kind, room.capacity ?? "", room.area ?? "", room.petFriendly ? "pet" : ""].join("|");
    byKey.set(key, [...(byKey.get(key) ?? []), room]);
  }

  const groups = [...byKey].map(([key, members]): RoomGroup => {
    const nights: RoomGroup["nights"] = {};
    for (const d of dates) {
      const statuses = members.map((room) => room.days[d] ?? "unknown");
      const open = statuses.filter((s) => s === "available").length;
      const status = open > 0 ? "available" : (FALLBACK_ORDER.find((s) => statuses.includes(s)) ?? "unknown");
      nights[d] = { open, status };
    }
    const first = members[0];
    return {
      key,
      kind: first.kind,
      capacity: first.capacity,
      area: first.area,
      petFriendly: first.petFriendly,
      rooms: members,
      nights,
      price: priceRange(members, dates),
    };
  });

  return groups.sort(
    (a, b) =>
      (a.price?.min ?? Infinity) - (b.price?.min ?? Infinity) ||
      (a.capacity ?? Infinity) - (b.capacity ?? Infinity) ||
      a.kind.localeCompare(b.kind, "ko"),
  );
}

export type ResultSort = "national" | "price" | "nights";

export const RESULT_SORT_LABEL: Record<ResultSort, string> = {
  national: "국립 먼저",
  price: "낮은 가격",
  nights: "빈 날 많은 순",
};

/** "national" keeps the server's order (national first, then more open nights). */
export function sortForests(forests: ForestVacancy[], sort: ResultSort, dates: string[]): ForestVacancy[] {
  if (sort === "national") return forests;
  const lowest = (f: ForestVacancy) => priceRange(f.rooms, dates)?.min ?? Infinity;
  return [...forests].sort((a, b) =>
    sort === "price"
      ? lowest(a) - lowest(b) || b.availableDates.length - a.availableDates.length
      : b.availableDates.length - a.availableDates.length || lowest(a) - lowest(b),
  );
}
