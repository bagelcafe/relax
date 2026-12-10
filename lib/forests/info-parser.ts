/**
 * Parses foresttrip's facility search page (시설검색, /pot/is/fs/selectFcltSrchView.do).
 * Each forest on the page has a map marker whose info window carries the
 * photo, address, phone, closed day and homepage, followed by its coordinates.
 */

export type ForestInfo = {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  closedDay: string | null;
  photo: string | null;
  homepage: string | null;
  lat: number | null;
  lng: number | null;
};

const ENTRY = /\{content\s*:\s*'<div class="map_info"[\s\S]*?latlng\s*:\s*new daum\.maps\.LatLng\(([\d.]+),\s*([\d.]+)\)/g;

export function parseFacilityPage(html: string): ForestInfo[] {
  const result: ForestInfo[] = [];
  for (const match of html.matchAll(ENTRY)) {
    // The info window is built by string concatenation: drop the `' +` joins first.
    const block = match[0].replace(/'\s*\+\s*'/g, "");
    const id = block.match(/<input type="hidden" id="([A-Z0-9]+)">/)?.[1];
    if (!id) continue;
    const lat = Number(match[1]);
    const lng = Number(match[2]);
    result.push({
      id,
      name: clean(block.match(/<div class="info_title">([\s\S]*?)<\/div>/)?.[1]) ?? id,
      address: clean(block.match(/<li class="icon_01">([\s\S]*?)<\/li>/)?.[1]),
      phone: clean(block.match(/<li class="icon_02">([\s\S]*?)<\/li>/)?.[1]),
      closedDay: clean(block.match(/<li class="icon_03">([\s\S]*?)<\/li>/)?.[1]?.replace(/^\s*휴무일\s*:\s*/, "")),
      photo: block.match(/<div class="thumb"><img[^>]*src="(https:\/\/[^"]+)"/)?.[1] ?? null,
      homepage: block.match(/<div class="info_button">\s*<a href="(https?:\/\/[^"]+)"/)?.[1] ?? null,
      lat: Number.isFinite(lat) && lat > 0 ? lat : null,
      lng: Number.isFinite(lng) && lng > 0 ? lng : null,
    });
  }
  return result;
}

/** "(1/47)" -> 47 */
export function parsePageCount(html: string): number {
  return Number(html.match(/paging_count">\(\d+\/(\d+)\)/)?.[1] ?? 1);
}

function clean(text: string | undefined): string | null {
  const value = text?.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  return value ? value : null;
}
