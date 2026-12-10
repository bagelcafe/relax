/**
 * Collects each forest's address, phone, closed day, photo, homepage and
 * coordinates from foresttrip's facility search page (시설검색) and writes
 * lib/forests/forest-info.json. The data rarely changes; rerun by hand when needed:
 *
 *   bun scripts/build-forest-info.ts   (from the project root)
 *
 * Pages are fetched one at a time with a pause, to keep load on foresttrip low.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { forests } from "../lib/forests/catalog";
import { parseFacilityPage, parsePageCount, type ForestInfo } from "../lib/forests/info-parser";

const PAGE_URL = "https://www.foresttrip.go.kr/pot/is/fs/selectFcltSrchView.do?hmpgId=FRIP&menuId=002001&sortType=ALL&initYn=N";
const PAUSE_MS = 1000;
const OUT = join(process.cwd(), "lib", "forests", "forest-info.json");

async function fetchPage(page: number): Promise<string> {
  const response = await fetch(`${PAGE_URL}&nowPage=${page}`, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; relax-forest-vacancy/0.1)" },
  });
  if (!response.ok) throw new Error(`page ${page}: HTTP ${response.status}`);
  return response.text();
}

const first = await fetchPage(1);
const pages = parsePageCount(first);
const found = new Map<string, ForestInfo>();
for (const info of parseFacilityPage(first)) found.set(info.id, info);

for (let page = 2; page <= pages; page++) {
  await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  for (const info of parseFacilityPage(await fetchPage(page))) found.set(info.id, info);
  process.stdout.write(`\r${page}/${pages} pages, ${found.size} facilities`);
}
console.log();

const known = new Set(forests.map((f) => f.id));
const result = [...found.values()].filter((info) => known.has(info.id)).sort((a, b) => a.id.localeCompare(b.id));
const missing = forests.filter((f) => !found.has(f.id)).map((f) => `${f.id} ${f.name}`);

writeFileSync(OUT, JSON.stringify(result, null, 1) + "\n");
console.log(`wrote ${result.length} of ${forests.length} forests to ${OUT}`);
if (missing.length) console.log(`not on the facility page: ${missing.join(", ")}`);
