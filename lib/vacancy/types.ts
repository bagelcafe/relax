import type { DateRange } from "@/lib/dates";
import type { ForestType, SidoCode } from "@/lib/forests/catalog";

export type FacilityCategory = "lodging" | "camping";

export const FACILITY_CATEGORY_CODE: Record<FacilityCategory, "01" | "02"> = {
  lodging: "01",
  camping: "02",
};

export const FACILITY_CATEGORY_LABEL: Record<FacilityCategory, string> = {
  lodging: "숙소",
  camping: "야영장",
};

/** Normalized availability of one room on one night. */
export type DayStatus =
  | "available" // 예약가능
  | "waitlist" // 대기가능
  | "full" // 예약 및 대기 완료
  | "priority" // 우선예약기간
  | "lottery" // 추첨예약기간
  | "closed" // 공사중·휴무일
  | "unknown"; // 조회 범위 밖 등

export type RoomAvailability = {
  goodsId: string;
  name: string;
  /** 숲속의집, 휴양관, 연립동, 야영데크 ... */
  kind: string;
  capacity: number | null;
  area: string | null;
  petFriendly: boolean;
  days: Record<string, DayStatus>;
  /** Price per night in won by stay date, when foresttrip returned one. */
  prices?: Record<string, number>;
};

export type ForestVacancy = {
  forestId: string;
  forestName: string;
  forestType: ForestType;
  city: string;
  sido: SidoCode;
  category: FacilityCategory;
  /** Rooms with at least one available night in the requested range. */
  rooms: RoomAvailability[];
  /** Nights in the requested range with at least one available room. */
  availableDates: string[];
  fetchedAt: string;
  /** Thumbnail from the foresttrip facility search, when known. */
  photo?: string | null;
  /** Answered from a stored result older than a few minutes; a refresh runs after the response. */
  stale?: boolean;
};

export type VacancyFailureReason =
  | "not_configured" // FORESTTRIP_ID / FORESTTRIP_PASSWORD missing
  | "login_failed"
  | "netfunnel_required" // foresttrip rejected the room list even with a waiting-room key
  | "queue_timeout" // our turn in the NetFunnel waiting room did not come in time
  | "queue_blocked" // NetFunnel refused us a ticket
  | "time_budget" // foresttrip was too slow to answer within this request's time limit
  | "upstream_error"
  | "out_of_window"; // the service checks only today through the end of this month

export type ForestVacancyFailure = {
  forestId: string;
  forestName: string;
  reason: VacancyFailureReason;
};

export type VacancyQuery = {
  range: DateRange;
  sido?: SidoCode;
  forestIds?: string[];
  category?: FacilityCategory;
  /** Minimum room capacity. */
  people?: number;
};

export type VacancyResult = {
  query: VacancyQuery;
  forests: ForestVacancy[];
  failures: ForestVacancyFailure[];
  /** Forests skipped because the query matched more than the per-request limit. */
  truncated: number;
  checkedAt: string;
};
