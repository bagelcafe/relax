/**
 * Loads 2025-03 … 2026-02 reservations from the 산림청 국립자연휴양림 예약정보 API,
 * aggregates them into monthly occupancy and upserts `monthly_occupancy` in Supabase.
 *
 *   bun scripts/backfill-reservations.ts            # fetch + save to Supabase
 *   bun scripts/backfill-reservations.ts --dry-run  # fetch + print summary only
 *
 * Bun loads `.env` automatically. Needs FOREST_API_KEY, and for saving
 * NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SECRET_KEY.
 *
 * Raw pages are cached under `.cache/forest-api/` so a run that hits the daily
 * request limit (1,000 calls on a development key) resumes where it stopped.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { lastDayOfMonth, toCompact } from "@/lib/dates";
import { forestApiKey } from "@/lib/env";
import { getForest } from "@/lib/forests/catalog";
import { computeMonthlyOccupancy, OCCUPANCY_MONTHS, type ReservationRecord } from "@/lib/occupancy/compute";
import { saveMonthlyOccupancy } from "@/lib/occupancy/repository";

const ENDPOINT =
  "https://apis.data.go.kr/1400000/nationalRecreationForestReservationService/nationalRecreationForestReservationList";
const PAGE_SIZE = 1000;
const CACHE_DIR = path.join(process.cwd(), ".cache", "forest-api");
const DELAY_MS = 200;

const dryRun = process.argv.includes("--dry-run");

async function main() {
  const key = forestApiKey();
  if (!key) throw new Error("FOREST_API_KEY is not set in .env");
  await mkdir(CACHE_DIR, { recursive: true });

  const records: ReservationRecord[] = [];
  const statuses = new Map<string, number>();
  let calls = 0;

  for (const month of OCCUPANCY_MONTHS) {
    const start = `${month}01`;
    const end = toCompact(lastDayOfMonth(month));
    let page = 1;
    let total = Infinity;
    while ((page - 1) * PAGE_SIZE < total) {
      const { items, totalCount, fromCache } = await loadPage(key, start, end, page);
      if (!fromCache) calls += 1;
      total = totalCount;
      for (const item of items) {
        records.push(item);
        statuses.set(item.status, (statuses.get(item.status) ?? 0) + 1);
      }
      process.stdout.write(`\r${month} page ${page}/${Math.max(1, Math.ceil(total / PAGE_SIZE))}   `);
      page += 1;
    }
    process.stdout.write(`\r${month}: ${total} records${" ".repeat(20)}\n`);
  }

  console.log(`\nAPI calls this run: ${calls}, records: ${records.length}`);
  console.log("status values:", Object.fromEntries(statuses));

  const rows = computeMonthlyOccupancy(records, OCCUPANCY_MONTHS);
  const unknown = [...new Set(rows.map((r) => r.forestId))].filter((id) => !getForest(id));
  if (unknown.length) console.warn("insttid without a foresttrip match:", unknown.join(", "));

  const byForest = new Map<string, number[]>();
  for (const row of rows) byForest.set(row.forestId, [...(byForest.get(row.forestId) ?? []), row.rate]);
  console.table(
    [...byForest].slice(0, 50).map(([id, rates]) => ({
      forest: getForest(id)?.name ?? id,
      avg: `${Math.round((rates.reduce((a, b) => a + b, 0) / rates.length) * 100)}%`,
    })),
  );

  if (dryRun) {
    console.log("--dry-run: skipped saving to Supabase");
    return;
  }
  await saveMonthlyOccupancy(rows);
  console.log(`saved ${rows.length} rows to monthly_occupancy`);
}

async function loadPage(key: string, start: string, end: string, page: number) {
  const file = path.join(CACHE_DIR, `${start}-${end}-p${page}.xml`);
  let xml: string | null = await readFile(file, "utf8").catch(() => null);
  const fromCache = xml !== null;

  if (xml === null) {
    const url = new URL(ENDPOINT);
    // Encoding keys already contain %XX escapes; decode first so URLSearchParams encodes exactly once.
    url.searchParams.set("serviceKey", key.includes("%") ? decodeURIComponent(key) : key);
    url.searchParams.set("pageNo", String(page));
    url.searchParams.set("numOfRows", String(PAGE_SIZE));
    url.searchParams.set("startStngDt", start);
    url.searchParams.set("endStngDt", end);
    const response = await fetch(url);
    xml = await response.text();
    const code = tag(xml, "resultCode");
    if (!response.ok || (code && code !== "00")) {
      const reason = tag(xml, "returnAuthMsg") ?? tag(xml, "errMsg") ?? tag(xml, "resultMsg") ?? response.statusText;
      throw new Error(`API error on ${start}-${end} page ${page}: ${reason} (HTTP ${response.status}). Re-run later to resume.`);
    }
    await writeFile(file, xml);
    await new Promise((r) => setTimeout(r, DELAY_MS));
  }

  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(
    ([, body]): ReservationRecord => ({
      insttid: tag(body, "insttid") ?? "",
      insttnm: tag(body, "insttnm") ?? "",
      goodsnm: tag(body, "goodsnm") ?? "",
      stngdt: tag(body, "stngdt") ?? "",
      status: tag(body, "status") ?? "",
    }),
  );
  return { items, totalCount: Number(tag(xml, "totalCount") ?? items.length), fromCache };
}

function tag(xml: string, name: string): string | null {
  const value = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1];
  return value === undefined ? null : decodeEntities(value.trim());
}

function decodeEntities(s: string) {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
