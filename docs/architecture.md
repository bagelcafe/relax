# 시스템 구조 설계 (초안 v2)

> 상태: 초안 · 작성일 2026-12-10
> 목표: 사용자가 채팅이나 필터로 요청하면 그 시점에 자연휴양림 빈방을 조회해 보여 주고, 휴양림을 고르면 2025-03 ~ 2026-02 (12개월) 월별 평균 예약률을 함께 보여 준다.

## 1. 핵심 원칙

- **빈방은 요청할 때만 조회한다.** 채팅 질문이나 수동 필터 선택이 있을 때만 숲나들e를 조회하고, 주기적인 백그라운드 수집은 하지 않는다.
- **진입 방식은 두 가지다.**
  - 대화형 채팅: "이번 주 빈방 있어?", "강원도 다음 주말"처럼 묻는다.
  - 수동 필터: 날짜와 지역을 직접 고른다.
  - 두 방식은 같은 조회 함수를 쓴다.
- **국립·공립·사립을 모두 보여 준다.** 데이터가 있는 범위까지 보여 주고, 없는 항목은 "정보 없음"으로 표시한다.

## 2. 데이터 소스

| # | 소스 | 용도 | 방식 | 인증 |
|---|---|---|---|---|
| A | 숲나들e **월별현황조회** (`/rep/or/sssn/monthRsrvtStatus.do`) | 빈방 조회 (휴양림·객실별 월 달력, 국립·공립·사립) | 서버에서 로그인한 세션으로 내부 JSON 요청 호출 (2.1 참고) | `.env`의 `FORESTTRIP_ID`, `FORESTTRIP_PASSWORD` |
| A' | 숲나들e 일반예약 검색 (`/rep/or/fcfsRsrvtMain.do`) | A가 실패할 때 대체 경로 (지역·날짜별 예약 가능 시설) | 로그인 없이 파싱 | 없음 |
| B | 산림청_국립자연휴양림 예약정보 API (data.go.kr 15134227) | 월별 평균 예약률 (국립) | REST/XML, 2025-03-01 ~ 2026-02-28만 한 번 적재 | `DATA_GO_KR_SERVICE_KEY` |
| C | 한국관광공사 TourAPI `KorService2` | 휴양림 소개, 주소, 좌표, 이미지 (국립·공립·사립) | REST/JSON, 주 1회 동기화 | `TOUR_API_SERVICE_KEY` |

### 2.1 월별현황조회 실측 결과 (2026-12-10, 로그인 상태에서 확인)

- **조회 가능 월:** 이번 달부터 3개월(`202612`, `202701`, `202702`)
- **시/도 코드:**
  - `1` 서울/인천/경기
  - `2` 강원
  - `3` 충북
  - `4` 대전/충남
  - `5` 전북
  - `6` 전남광주
  - `7` 대구/경북
  - `8` 부산/경남
  - `9` 제주
- **휴양림 목록:** 국립·공립·사립이 한 목록에 나온다. 강원만 31곳이다.
  - 국립: `0111` 같은 4자리 코드. 예: `[국립](강릉시)대관령자연휴양림`
  - 공립·사립: `ID02030100` 같은 형식. 예: `[공립](강릉시)임해자연휴양림`
  - 산림청 API의 `insttid`와 국립 코드가 같은 체계일 가능성이 높아 매핑이 쉬울 것으로 보인다. 실제 데이터로 확인이 필요하다.
- **숙박시설 구분:** `01` 숙소(`01001` 숲속의집, `01002` 휴양관, `01003` 연립동), `02` 야영장
- **조회 호출 순서** (모두 POST, JSON 본문):

  | 순서 | 엔드포인트 | 내용 |
  |---|---|---|
  | 1 | `/rep/or/selectInsttListForMonthRsrvt.do` | 시/도 → 휴양림 목록 |
  | 2 | `/rep/or/selectSthngListForMonthRsrvt.do`, `/rep/or/selectSthngDtlListForMonthRsrvt.do` | 숙박시설 구분과 세부 구분 |
  | 3 | `/rep/or/sssn/selectRsrvtGoodsListForMonthRsrvt.do` | 객실 목록. **NetFunnel 키(`netfunnelKey`)가 필요하다.** 키가 없으면 `netfunnelRslt: "N"`과 "비정상적인 접근" 응답이 온다 |
  | 4 | `/rep/or/selectRsrvtAvailInfoListForMonthRsrvt.do` | 객실 5개씩 묶어 월 전체 날짜별 상태를 받는다. 파라미터: `insttId`, `upperGoodsClsscCd`, `goodsIdList`, `srchDate`, `lastDay`, `inqurSctin` |

- **4번 응답 (객실 × 날짜 1건):**
  - 날짜·객실: `useDt`, `goodsId`, `goodsNm`, `goodsClsscNm`
  - 정원·면적: `mnmmAccptCnt`(정원), `insttArea`(면적)
  - 예약 상태: `rsrvtAvail`, `rsrvtCnt`(예약 수), `wtngCnt`(대기 수), `goodsMxmmWtngCnt`(최대 대기 수)
  - 편의시설 여부: `arcndFclFg`(에어컨), `cmDogFclFg`(반려견), `dsprsFclFg`(장애인시설), `vccpFclYn`(바우처) 등
- **상태 판정 (화면 스크립트 기준):**

  | `rsrvtAvail` | 조건 | 의미 |
  |---|---|---|
  | `Y` | `rsrvtCnt == 0` | **예약가능** |
  | `Y` | `rsrvtCnt > 0` 이고 `wtngCnt < goodsMxmmWtngCnt` | 대기가능 |
  | `Y` | 그 외 | 예약 및 대기 완료 |
  | `PRIOR` | | 우선예약기간 |
  | `DRLTS`, `WEEKEND_DRLTS` | | 추첨예약기간 |
  | `REPAIR` | | 공사중 |
  | `PRNSL_DAY` | | 휴무일 |
  | `BEFORE_DATE`, `OVER_DATE` | | 조회 범위 밖 (지난 날짜, 예약 가능 기간 이후) |

- **캡차:** 페이지에 캡차 이미지(`/rep/cm/captchaImg.do`)가 있고, 검색할 때 새로 고쳐진다. 이번 확인에서는 캡차를 입력하지 않아도 조회됐다. 캡차를 요구하는 상황이 생기면 자동으로 우회하지 않고 대체 경로(A')로 넘어간다.

B API 명세:
- Base URL: `https://apis.data.go.kr/1400000/nationalRecreationForestReservationService`
- `GET /nationalRecreationForestReservationList`
- 파라미터: `serviceKey`, `pageNo`, `numOfRows`, `goodsNm`, `startStngDt`, `endStngDt`
- 응답 item: `stngdt`, `goodsnm`, `insttid`, `insttnm`, `status`

## 3. 전체 구조

```mermaid
flowchart LR
  U[사용자]

  subgraph Web[Next.js 16 on Vercel]
    CH[채팅 UI<br/>AI SDK useChat]
    FL[수동 필터 UI<br/>날짜·지역]
    FD[휴양림 상세<br/>월별 예약률 차트]
    RC[/api/chat<br/>streamText + tools/]
    RV[/api/vacancy/]
    RS[/api/forests/:id/stats/]
    SVC[vacancyService<br/>조회 + 캐시]
    FT[foresttripClient<br/>로그인 세션·파서]
  end

  subgraph SB[(Supabase Postgres)]
    F[forest]
    VC[vacancy_cache<br/>TTL 5분]
    SE[foresttrip_session]
    R[reservation_raw]
    S[monthly_occupancy]
  end

  LLM[LLM<br/>Vercel AI Gateway]
  A[숲나들e]
  B[산림청 예약정보 API]
  C[TourAPI]

  U --> CH --> RC
  U --> FL --> RV
  U --> FD --> RS
  RC <--> LLM
  RC -- tool: searchVacancy --> SVC
  RC -- tool: getForestStats --> S
  RV --> SVC
  SVC --> VC
  SVC --> FT --> A
  FT --> SE
  RS --> S
  B -. 1회 백필 스크립트 .-> R --> S
  C -. 주 1회 Cron .-> F
```

## 4. 구성 요소

### 4.1 채팅 (`/api/chat`)
- Vercel AI SDK의 `useChat`(클라이언트)와 `streamText`(서버)로 만든다. 모델은 AI Gateway를 거쳐 호출하고, 어떤 모델을 쓸지는 따로 정한다.
- 시스템 프롬프트에 **오늘 날짜(KST)** 를 넣는다. "이번 주"와 "이번 주말" 해석 규칙도 명시한다.
  - 기본값: 이번 주 = 오늘부터 이번 주 일요일까지
  - 해석 결과 날짜는 답변에 다시 보여 준다.
- 도구(tool):
  - `searchVacancy({ startDate, endDate, regions?, facilityTypes?, people? })`는 빈방 목록을 반환한다.
  - `getForestStats({ forestId })`는 월별 평균 예약률을 반환한다.
  - `findForest({ name })`는 이름으로 휴양림 ID를 찾는다.
- 도구 결과는 텍스트와 함께 **카드 UI**로 렌더링한다. 카드는 휴양림 이름, 날짜별 빈방, 상세 보기 버튼, 숲나들e 예약 링크로 구성한다.
- LLM은 빈방 데이터를 지어내지 않는다. 도구 결과에 없는 내용은 답하지 않는다.

### 4.2 수동 필터 (`/api/vacancy`)
- 화면에서 날짜(범위)와 시도를 고르고 "조회"를 누른다. 이 시점에만 `vacancyService`를 호출한다.
- 채팅 도구와 같은 `vacancyService.search()`를 쓰므로 결과 형식이 같다.

### 4.3 vacancyService + foresttripClient
- 조회 흐름:
  1. 지역 조건을 휴양림 목록으로 바꾼다. 휴양림 목록은 `forest` 테이블에서 읽는다.
  2. 휴양림마다 `vacancy_cache`에서 같은 (휴양림, 월) 결과를 찾는다. 5분 안에 받은 결과가 있으면 그대로 쓴다.
  3. 캐시가 없으면 `foresttripClient`가 로그인 세션으로 2.1의 3번(객실 목록)과 4번(날짜별 상태)을 호출한다.
  4. 2.1의 상태 판정표로 날짜·객실별 `available | waitlist | full | closed`를 만든다.
  5. 결과를 캐시에 저장하고, 요청한 날짜 범위만 걸러 반환한다.
- 요청 수 추정: 휴양림 1곳 = 객실 목록 1회 + (객실 수 ÷ 5)회. 객실이 40개면 9회다. 강원 31곳 전체는 약 300회가 된다. 그래서 채팅에서 지역만 말하면 결과를 휴양림 단위로 스트리밍하고, 휴양림 수 상한(예: 10곳)을 둔다. 상한을 넘으면 범위를 좁혀 달라고 되묻는다.
- NetFunnel: 객실 목록 호출에 대기열 키가 필요하다. 서버에서 정상적인 대기열 절차로 키를 받을 수 있는지가 이 구조의 핵심 검증 항목이다. 대기열을 건너뛰는 방식은 쓰지 않는다.
- 로그인 세션:
  - 서버에서 `.env`의 ID와 비밀번호로 로그인하고, 쿠키를 `foresttrip_session`에 암호화해 저장한다.
  - 만료되거나 401을 받으면 한 번 다시 로그인한다. 재로그인도 실패하면 A'(로그인 없는 일반예약 검색)로 넘어간다.
  - 로그인 시도 횟수를 제한해 계정 잠김을 막는다. 예: 10분에 최대 3회
- 원 사이트 보호:
  - 동시 요청 수를 제한한다. 예: 최대 3
  - 요청 사이에 지연을 둔다.
  - 한 번의 질문으로 조회하는 휴양림·월 조합 수에 상한을 둔다.
- 결과에는 항상 `fetched_at`을 넣어 "OO분 전 기준"으로 보여 준다. 예약은 숲나들e로 링크를 넘겨 진행하고, 이 서비스는 예약을 대행하지 않는다.

### 4.4 월별 평균 예약률 (B → `monthly_occupancy`)
- 대상 기간은 **2025-03-01 ~ 2026-02-28** (12개월)이다.
- **실측 결과 (2026-12-10, 2025-03-01 하루치 조회):**
  - 하루 `totalCount`는 1,216건이다. `numOfRows=1000`이 동작하므로 하루치를 받는 데 2페이지가 필요하다.
  - 첫 페이지 1,000건에 국립 휴양림 37곳이 있었다. 대관령은 `insttid=111`, `insttnm=대관령 자연휴양림`이고 36건이다.
  - **ID 매핑:** `insttid`(`111`)를 4자리로 0을 채우면 숲나들e 코드(`0111`)와 같다.
  - **객실 단위:** `goodsnm`은 객실 이름이다(`가래나무(2층)`, `고라니` 등). 숲나들e `goodsNm`과 형식이 같고, 같은 날 같은 객실이 중복된 경우는 없었다.
  - **`status` 값:** 명세 설명(확정/대기/취소)과 달리 `체크아웃`이 나온다. 이 날 1,000건은 모두 `체크아웃`이었다. 전체 값 목록은 백필할 때 수집해 확정한다.
- 적재 스크립트(`scripts/backfill-reservations.ts`)를 한 번 실행한다.
  - 예상 규모: 하루 약 1,200건 × 365일 ≈ 44만 건이다. 1,000건씩 받으면 **약 450회 호출**로, 개발계정 하루 한도(1,000회) 안에서 하루에 끝난다.
  - 월 단위로 `startStngDt`와 `endStngDt`를 나눠 페이지를 넘기며 받는다.
  - 진행 위치를 저장해 중단돼도 이어서 받는다.
- 예약률 계산:
  - 분자: 실제 이용으로 볼 상태(`체크아웃`, 확정 계열)인 고유 (`goodsnm`, `stngdt`) 수
  - 분모: 객실 수 × 그 달 일수. 객실 수는 숲나들e 객실 목록(현재 객실)을 쓰고, 없으면 그 해 API에 한 번이라도 나온 고유 `goodsnm` 수를 쓴다.
  - 휴무일과 공사 기간을 분모에서 뺄 수 없어서 실제 예약률보다 조금 낮게 나올 수 있다. 화면에 "추정치"라고 표시한다.
  - 함께 저장하는 값: 취소율(취소 상태가 있으면), 주말(금·토) 예약률
- 상세 화면에서는 12개월 막대 차트를 보여 준다. 이번 달과 같은 달은 강조한다.
- **공립·사립:** B에는 국립만 있다. 월별현황조회는 공립·사립의 `rsrvtCnt`도 주지만, 조회할 수 있는 달이 이번 달부터 3개월뿐이다. 그래서 2025-03 ~ 2026-02 과거 예약률은 **"예약률 정보 없음"** 으로 표시한다.
  - 나중에 넣을 수 있는 확장: 사용자가 조회할 때 받은 응답에서 지난 날짜(`BEFORE_DATE`)의 `rsrvtCnt`를 쌓아 두면, 앞으로는 공립·사립 예약률도 만들 수 있다. 이번 범위에는 넣지 않는다.

### 4.5 휴양림 마스터 (`forest`)
- 세 소스의 식별자가 서로 다르다. 숲나들e 휴양림 코드, B의 `insttid`, TourAPI `contentid`를 한 행에 묶는다.
- 열: `id`, `name`, `type`(국립/공립/사립), `sido`, `address`, `lat`, `lng`, `foresttrip_code`, `insttid`, `tour_content_id`, `image_url`, `overview`
- 처음에는 숲나들e 휴양림 목록을 기준으로 만든다. 나머지 ID는 이름과 주소로 자동 매칭하고, 맞지 않는 건은 직접 고친다.

## 5. 데이터베이스 (Supabase)

| 테이블 | 주요 열 | 비고 |
|---|---|---|
| `forest` | 위 4.5 참고 | 공개 읽기 |
| `vacancy_cache` | `forest_id`, `year_month`, `payload jsonb`, `fetched_at` | 5분 TTL, 서버 전용 |
| `foresttrip_session` | `cookie_encrypted`, `expires_at`, `last_login_at`, `fail_count` | 서버 전용, RLS로 클라이언트 접근 차단 |
| `reservation_raw` | `insttid`, `goodsnm`, `stngdt`, `status` | 백필 원본 |
| `backfill_progress` | `year_month`, `page_no`, `done` | 이어받기용 |
| `monthly_occupancy` | `forest_id`, `year_month`, `rate`, `weekend_rate`, `cancel_rate`, `source` | `source`: `api`(국립) / `foresttrip`(공립·사립) |

- 앱은 서버에서만 `service_role` 키로 접근한다. 브라우저에는 공개 읽기 테이블만 노출한다.

## 6. 환경 변수

| 이름 | 용도 | 위치 |
|---|---|---|
| `FORESTTRIP_ID`, `FORESTTRIP_PASSWORD` | 숲나들e 로그인 | `.env.local` / Vercel 환경 변수 (서버 전용) |
| `DATA_GO_KR_SERVICE_KEY` | 산림청 API | 서버 전용 |
| `TOUR_API_SERVICE_KEY` | TourAPI | 서버 전용 |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase 클라이언트 | 공개 |
| `SUPABASE_SERVICE_ROLE_KEY` | 서버 DB 접근 | 서버 전용 |
| `AI_GATEWAY_API_KEY` | LLM 호출 | 서버 전용 |
| `SESSION_ENCRYPTION_KEY` | 세션 쿠키 암호화 | 서버 전용 |

## 7. 위험과 확인할 사항

1. **로그인 방식.** 숲나들e는 일반회원 ID·비밀번호 로그인 외에 간편인증·금융인증서도 쓴다. 일반회원 로그인이 자동화 환경에서 막히지 않는지(캡차, 기기 인증 등) 확인해야 한다.
2. **이용약관과 계정.** 개인 계정 하나로 여러 사용자의 조회를 처리하는 구조다. 약관 위반이나 계정 정지 가능성을 확인해야 한다. 막히면 A'(로그인 없는 일반예약 검색)를 주 경로로 바꾼다.
3. **NetFunnel 대기열 (가장 큰 위험).** 객실 목록 호출(`selectRsrvtGoodsListForMonthRsrvt.do`)이 NetFunnel 키를 서버에서 검사한다. 서버 코드가 정상적인 대기열 절차로 키를 받을 수 없으면 A 경로 전체가 막힌다. 구현의 첫 단계에서 이것부터 검증한다.
4. **응답 시간.** 휴양림 1곳에 약 (1 + 객실 수 ÷ 5)회 요청이 생긴다. 강원 전체를 조회하면 약 300회다. 서버 함수의 실행 시간 제한 안에 끝나는지 측정해야 한다. 채팅은 스트리밍으로 진행 상황을 보여 준다.
5. **예약률 정의.** `goodsnm`이 객실 단위인지 실제 데이터로 확인해야 한다.
6. **"이번 주" 해석.** 오늘부터 일요일까지로 볼지, 오늘부터 7일로 볼지 정해야 한다.
