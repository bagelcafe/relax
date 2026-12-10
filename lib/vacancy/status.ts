import type { DayStatus } from "./types";

/** One row of foresttrip `selectRsrvtAvailInfoListForMonthRsrvt.do` (room × night). */
export type ForesttripAvailRow = {
  insttId: string;
  goodsId: string;
  goodsNm: string;
  goodsClsscNm: string;
  useDt: string; // YYYYMMDD
  rsrvtAvail: string;
  rsrvtCnt: number;
  wtngCnt: number;
  goodsMxmmWtngCnt: number;
  mnmmAccptCnt?: string | null;
  mxmmAccptCnt?: string | null;
  insttArea?: string | null;
  cmDogFclFg?: string | null;
};

/**
 * Mirrors the classification in foresttrip's month view script:
 * `Y` with no reservation = 예약가능, `Y` with free waitlist slots = 대기가능,
 * other codes mark priority/lottery periods, repairs and holidays.
 */
export function classifyDay(row: Pick<ForesttripAvailRow, "rsrvtAvail" | "rsrvtCnt" | "wtngCnt" | "goodsMxmmWtngCnt">): DayStatus {
  switch (row.rsrvtAvail) {
    case "Y":
      if (row.rsrvtCnt <= 0) return "available";
      return row.wtngCnt < row.goodsMxmmWtngCnt ? "waitlist" : "full";
    case "PRIOR":
      return "priority";
    case "DRLTS":
    case "WEEKEND_DRLTS":
      return "lottery";
    case "REPAIR":
    case "PRNSL_DAY":
      return "closed";
    default:
      return "unknown";
  }
}

export const DAY_STATUS_LABEL: Record<DayStatus, string> = {
  available: "예약가능",
  waitlist: "대기가능",
  full: "마감",
  priority: "우선예약",
  lottery: "추첨예약",
  closed: "휴무·공사",
  unknown: "-",
};
