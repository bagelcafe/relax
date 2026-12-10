import infoList from "./forest-info.json";
import type { ForestInfo } from "./info-parser";

export type { ForestInfo };

/** Collected by scripts/build-forest-info.ts from foresttrip's facility search page. */
const byId = new Map((infoList as ForestInfo[]).map((info) => [info.id, info]));

export function getForestInfo(id: string): ForestInfo | null {
  return byId.get(id) ?? null;
}

/** Kakao Map links that work without an API key: the place on the map and directions to it. */
export function kakaoMapLinks(info: Pick<ForestInfo, "name" | "lat" | "lng">) {
  if (info.lat === null || info.lng === null) return null;
  const place = `${encodeURIComponent(info.name)},${info.lat},${info.lng}`;
  return { map: `https://map.kakao.com/link/map/${place}`, directions: `https://map.kakao.com/link/to/${place}` };
}
