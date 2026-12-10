import { getForest } from "@/lib/forests/catalog";
import { getSupabase } from "@/lib/supabase/server";

import { OCCUPANCY_MONTHS, type MonthlyOccupancy } from "./compute";

export type ForestStats =
  | { status: "ok"; forestId: string; months: MonthlyOccupancy[]; average: number; peak: MonthlyOccupancy }
  | {
      status: "unavailable";
      forestId: string;
      /** not_national: public/private, no public data. no_data: national but absent from the public data. */
      reason: "not_national" | "no_data" | "not_configured" | "unknown_forest" | "error";
    };

type Row = {
  forest_id: string;
  year_month: string;
  rate: number | string;
  weekend_rate: number | string;
  booked_nights: number;
  room_count: number;
  cancelled_count: number;
};

export async function getForestStats(forestId: string): Promise<ForestStats> {
  const forest = getForest(forestId);
  if (!forest) return { status: "unavailable", forestId, reason: "unknown_forest" };
  if (forest.type !== "national") return { status: "unavailable", forestId, reason: "not_national" };

  const supabase = getSupabase();
  if (!supabase) return { status: "unavailable", forestId, reason: "not_configured" };

  const { data, error } = await supabase
    .from("monthly_occupancy")
    .select("forest_id, year_month, rate, weekend_rate, booked_nights, room_count, cancelled_count")
    .eq("forest_id", forestId)
    .in("year_month", OCCUPANCY_MONTHS)
    .order("year_month");

  if (error) {
    console.error("[stats]", forestId, error.code, error.message);
    return { status: "unavailable", forestId, reason: "error" };
  }
  if (!data?.length) return { status: "unavailable", forestId, reason: "no_data" };

  const months = (data as Row[]).map(
    (row): MonthlyOccupancy => ({
      forestId: row.forest_id,
      yearMonth: row.year_month,
      rate: Number(row.rate),
      weekendRate: Number(row.weekend_rate),
      bookedNights: row.booked_nights,
      roomCount: row.room_count,
      cancelledCount: row.cancelled_count,
    }),
  );
  const average = months.reduce((sum, m) => sum + m.rate, 0) / months.length;
  const peak = months.reduce((best, m) => (m.rate > best.rate ? m : best), months[0]);
  return { status: "ok", forestId, months, average, peak };
}

export async function saveMonthlyOccupancy(rows: MonthlyOccupancy[]) {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase is not configured (NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY)");
  const payload = rows.map((r) => ({
    forest_id: r.forestId,
    year_month: r.yearMonth,
    rate: Number(r.rate.toFixed(4)),
    weekend_rate: Number(r.weekendRate.toFixed(4)),
    booked_nights: r.bookedNights,
    room_count: r.roomCount,
    cancelled_count: r.cancelledCount,
    source: "forest_api",
    updated_at: new Date().toISOString(),
  }));
  for (let i = 0; i < payload.length; i += 500) {
    const { error } = await supabase.from("monthly_occupancy").upsert(payload.slice(i, i + 500));
    if (error) throw new Error(`monthly_occupancy upsert failed: ${error.message}`);
  }
}
