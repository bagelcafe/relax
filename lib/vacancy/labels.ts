import type { VacancyFailureReason } from "./types";

export const FAILURE_LABEL: Record<VacancyFailureReason, string> = {
  not_configured: "숲나들e 계정(FORESTTRIP_ID, FORESTTRIP_PASSWORD)이 설정되지 않았습니다.",
  login_failed: "숲나들e 로그인에 실패했습니다.",
  netfunnel_required: "숲나들e가 접속 대기열(NetFunnel)을 거친 요청을 받아 주지 않아 실시간 정보를 가져오지 못했습니다.",
  queue_timeout: "숲나들e 접속 대기열이 길어 정해진 시간 안에 차례가 오지 않았습니다. 잠시 후 다시 시도해 주세요.",
  queue_blocked: "숲나들e 접속 대기열에서 접속을 막았습니다. 잠시 후 다시 시도해 주세요.",
  time_budget: "숲나들e 응답이 늦어 이번 조회 시간 안에 확인하지 못했습니다. 뒤에서 계속 확인하고 있으니 잠시 후 다시 찾으면 바로 나옵니다.",
  upstream_error: "숲나들e 응답을 받지 못했습니다.",
  out_of_window: "이번 달만 조회할 수 있습니다.",
};

const won = new Intl.NumberFormat("ko-KR");

/** Nightly price over the given dates: "1박 58,000원" or "1박 58,000–106,000원". Null when no price is known. */
export function formatNightPrice(prices: Record<string, number> | undefined, dates: string[]): string | null {
  const values = dates.map((d) => prices?.[d]).filter((p): p is number => typeof p === "number");
  if (values.length === 0) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  return min === max ? `1박 ${won.format(min)}원` : `1박 ${won.format(min)}–${won.format(max)}원`;
}

export function formatWon(price: number): string {
  return `${won.format(price)}원`;
}
