import rawForests from "./forests.json";

export type ForestType = "national" | "public" | "private";

export type Forest = {
  /** foresttrip.go.kr institution id, e.g. "0111" (national) or "ID02030100" */
  id: string;
  name: string;
  type: ForestType;
  city: string;
  sido: SidoCode;
};

export const SIDO = {
  "1": "서울/인천/경기",
  "2": "강원",
  "3": "충북",
  "4": "대전/충남",
  "5": "전북",
  "6": "전남/광주",
  "7": "대구/경북",
  "8": "부산/경남",
  "9": "제주",
} as const;

export type SidoCode = keyof typeof SIDO;

export const SIDO_CODES = Object.keys(SIDO) as SidoCode[];

export const FOREST_TYPE_LABEL: Record<ForestType, string> = {
  national: "국립",
  public: "공립",
  private: "사립",
};

export const forests: readonly Forest[] = rawForests as Forest[];

const byId = new Map(forests.map((forest) => [forest.id, forest]));

export function getForest(id: string): Forest | undefined {
  return byId.get(id);
}

export function forestsInSido(sido: SidoCode): Forest[] {
  return forests.filter((forest) => forest.sido === sido);
}

export function isSidoCode(value: unknown): value is SidoCode {
  return typeof value === "string" && value in SIDO;
}

/** Map free-form region words ("강원도", "제주", "경기") to sido codes. */
export function resolveSido(text: string): SidoCode | undefined {
  const t = text.replace(/\s/g, "");
  const aliases: Array<[RegExp, SidoCode]> = [
    [/서울|인천|경기/, "1"],
    [/강원/, "2"],
    [/충북|충청북/, "3"],
    [/대전|충남|충청남|세종/, "4"],
    [/전북|전라북/, "5"],
    [/전남|전라남|광주/, "6"],
    [/대구|경북|경상북/, "7"],
    [/부산|울산|경남|경상남/, "8"],
    [/제주/, "9"],
  ];
  return aliases.find(([pattern]) => pattern.test(t))?.[1];
}

const normalize = (s: string) => s.replace(/\s|자연휴양림|휴양림/g, "");

/** Find forests whose name or city contains the query (ignores spaces and "자연휴양림"). */
export function searchForests(query: string, limit = 10): Forest[] {
  const q = normalize(query);
  if (!q) return [];
  return forests
    .filter((forest) => normalize(forest.name).includes(q) || forest.city.includes(q))
    .slice(0, limit);
}

/**
 * The public-data reservation API identifies national forests with a numeric
 * `insttid` (e.g. "111"); foresttrip uses the zero-padded form ("0111").
 */
export function forestIdFromInsttId(insttId: string): string {
  return insttId.padStart(4, "0");
}

/** Official 숲나들e home page. */
export const FORESTTRIP_HOME = "https://www.foresttrip.go.kr/main.do?hmpgId=FRIP";

export function foresttripMonthUrl(): string {
  return "https://www.foresttrip.go.kr/rep/or/sssn/monthRsrvtStatus.do?hmpgId=FRIP&menuId=001004";
}
