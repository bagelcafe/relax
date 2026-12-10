import type { VacancyFailureReason } from "./types";

export const FAILURE_LABEL: Record<VacancyFailureReason, string> = {
  not_configured: "숲나들e 계정(FORESTTRIP_ID, FORESTTRIP_PASSWORD)이 설정되지 않았습니다.",
  login_failed: "숲나들e 로그인에 실패했습니다.",
  netfunnel_required: "숲나들e가 접속 대기열(NetFunnel)을 거친 요청만 받아서 실시간 정보를 가져오지 못했습니다.",
  upstream_error: "숲나들e 응답을 받지 못했습니다.",
  out_of_window: "숲나들e는 이번 달부터 3개월까지만 조회할 수 있습니다.",
};
