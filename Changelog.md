# Changelog

이 프로젝트의 수정 이력을 기록합니다. 새 항목은 위에 추가합니다.

## 2026-12-10 · NetFunnel 대기열을 거쳐 실시간 빈방 조회

### 변경

- `lib/vacancy/netfunnel.ts`: 숲나들e의 접속 대기열(NetFunnel)에서 번호표를 받는 클라이언트를 추가했습니다. 월별현황 화면 스크립트(`/js/netfunnel.js`)와 같은 순서로 동작합니다.
  1. `5101`: 번호표를 받습니다. 바로 들어가도 되면 `200`이 옵니다.
  2. `201`(대기): 서버가 알려 준 시간(1–30초)만큼 기다렸다가, 같은 키로 `5002`를 보내 차례를 확인합니다.
  3. `5004`: 쓰고 난 번호표를 반납합니다.
  - 키를 만들어 내거나 대기를 건너뛰지 않습니다. 30초 안에 차례가 오지 않으면 번호표를 반납하고 `queue_timeout`으로 끝냅니다. 차단(`301`, `302`)은 `queue_blocked`입니다.
  - NetFunnel은 발급한 서버로 반납해야 해서, 쿠키를 클라이언트마다 따로 보관합니다.
- `ForesttripClient`: 객실 목록 요청 전에 `action8` 번호표를 받아 `netfunnelKey`로 보내고, 응답을 받으면 반납합니다. 번호표는 인스턴스마다 한 번에 하나만 받습니다. 화면과 같게 `lastDay`(YYYYMMDD)도 보냅니다.
- 실패 사유 `queue_timeout`, `queue_blocked`와 안내 문구를 추가했습니다.
- 테스트 7개 추가(총 46개)

### 실제로 확인한 것

- 대관령, 12월 11일–12일, 숙소 조건으로 실시간 빈방을 받았습니다. 금요일은 휴양관 6실 예약 가능, 토요일은 모두 대기 가능입니다.
  - 로그인과 번호표 대기를 포함해 약 10초가 걸렸고, 대기 인원은 0명이었습니다.
- 채팅에서 "이번 주말 대관령자연휴양림 빈방 알려줘"를 물으면 객실별 날짜 상태 표와 요약이 나옵니다.
- 월별현황 화면의 캡차(자동예약방지문자)는 예약 단계에서만 쓰입니다. 조회 요청에는 들어가지 않습니다.

### 주의

- 숲나들e 이용약관에 자동화된 접근을 제한하는 조항이 있는지 확인하지 않았습니다. 요청량을 낮게 유지합니다(5분 캐시, 한 번에 최대 10곳, 번호표는 하나씩).

## 2026-12-10 · 서비스 이름 변경, 이번 달만 조회

### 변경

- 서비스 이름을 "숲빈방"에서 **"숲나들e 자연휴양림 이번달 현황"**으로 바꿨습니다. 화면 제목, 브라우저 탭 제목, 채팅 프롬프트에 반영했습니다.
- 제목 아래에 안내 두 개를 아이콘이 있는 보라색 알약 모양(`bg-primary`, `rounded-full`)으로 넣었습니다.
  - 제약 사항: 달력 아이콘과 "이번 달만 조회할 수 있습니다"
  - 공식 사이트: 지구본 아이콘과 https://www.foresttrip.go.kr/main.do?hmpgId=FRIP (`FORESTTRIP_HOME`). 새 탭에서 열립니다. 좁은 화면에서는 `www.foresttrip.go.kr`로 줄여 보여 주고, 링크와 스크린 리더용 이름은 전체 주소를 씁니다.
- 제목에 `break-keep`을 넣어 모바일에서 단어 중간에서 줄이 바뀌지 않게 했습니다.
- 조회 기간을 **오늘부터 이달 말일까지**로 제한했습니다. 전에는 숲나들e가 보여 주는 3개월이었습니다.
  - 서버(`searchVacancy`): 이달 말을 넘는 기간은 말일까지로 잘라 조회하고, 통째로 다음 달이면 `out_of_window`로 거절합니다. 이 규칙은 `lib/dates.ts`의 `thisMonthWindow`, `clampRange` 한 곳에 둡니다.
  - 직접 찾기: 날짜 입력의 최댓값이 이달 말일입니다. 그 뒤를 고르면 "이번 달(12월 31일까지)만 조회할 수 있습니다"가 나옵니다. "이번 주"처럼 기간을 미리 정해 둔 버튼도 이달 안으로 자르고, 기간이 통째로 다음 달이면 비활성화합니다.
  - 채팅: 기간을 이달 말까지로 잘라 말하고, 다음 달 질문에는 조회하지 않고 공식 사이트를 안내합니다.
- `bookableMonths`는 쓰는 곳이 없어져 지웠습니다.
- 테스트 3개 추가(총 39개)

## 2026-12-10 · 숲나들e 계정 변수 이름 호환

- `.env`에 계정이 `FOREST_ID`, `FOREST_PASSWORD`로 들어 있어서 코드(`FORESTTRIP_ID`, `FORESTTRIP_PASSWORD`)가 읽지 못했습니다. 그래서 빈방 조회가 로그인을 시도하지 않고 "계정 미설정"으로 끝났습니다.
- `lib/env.ts`가 두 이름을 모두 받도록 바꿨습니다. `FORESTTRIP_*`가 있으면 그것을 먼저 씁니다.
- `lib/vacancy/index.ts`: 계정이 없을 때의 상태를 싱글턴에 저장하지 않습니다. 전에는 첫 요청의 "계정 없음"이 서버를 재시작할 때까지 남았습니다.
- `ForesttripClient`: 로그인 뒤 월별현황 화면에 로그인 입력란이 다시 보이고 "로그아웃"이 없으면 `login_failed`로 처리합니다.

### 실제 계정으로 확인한 것

- **로그인은 성공합니다.**
  - `POST /com/login`이 302로 `/main.do`에 가고, 월별현황 화면에 "로그아웃"이 보입니다.
  - `signedVals`, `saltVals` 없이 `loginId`, `loginPwd`, `_csrf`만으로 됩니다.
- **객실 목록 요청은 NetFunnel 대기열 키가 없어 거절됩니다.** 대관령, 12월 11일–12일, 숙소 조건으로 조회한 결과는 `netfunnel_required`였습니다.
  - 대기열은 우회하지 않으므로, 실시간 빈방은 지금 구조로는 받을 수 없습니다.
  - 화면에는 안내 문구와 숲나들e 월별현황 링크를 보여 줍니다.

## 2026-12-10 · 월별 예약률 1년치 적재

### 실행

- Supabase에 마이그레이션(`20261210000000_init.sql`)을 적용하고, 서버용 `SUPABASE_SECRET_KEY`를 `.env`에 넣었습니다.
- `bun scripts/backfill-reservations.ts`로 2025-03 ~ 2026-02 예약 기록을 받아 `monthly_occupancy`에 저장했습니다.
  - 공공데이터 API 호출 338회, 기록 333,257건(상태는 "체크아웃" 333,256건, "체크인" 1건)
  - 저장 552행 = 국립 46곳 × 12개월. 공공데이터의 기관 코드는 모두 숲나들e 목록과 맞았습니다.
- 국립 48곳 중 2곳은 이 기간 데이터에 나오지 않습니다. 공립 127곳과 사립 10곳은 원본 데이터가 없어 계속 "정보 없음"입니다.

### 확인한 것

- `GET /api/forests/0111/stats`가 `status: "ok"`와 12개월 값을 돌려줍니다.
- 채팅에서 "유명산자연휴양림은 언제 붐벼?"를 물으면 차트가 나옵니다. 12개월 평균은 55%, 가장 붐빈 달은 8월(91%)입니다. 답변도 이 값을 근거로 설명합니다.
- 연평균이 높은 곳은 무의도·신시도 86%, 용지봉 85%이고, 낮은 곳은 청옥산 21%입니다.

### 변경

- 공공데이터에 기록이 없는 휴양림은 차트 자리에 "정보 없음"을 보여 줍니다.
  - 공립·사립(`not_national`): 공공데이터가 국립만 제공한다고 안내합니다.
  - 기록이 없는 국립 2곳, 중미산(`0108`)과 진부령(`0306`)(`no_data`): 이 기간 예약 기록이 없다고 안내합니다. 전에는 "관리자가 적재하면 표시됩니다"로 잘못 나왔습니다.
- DB 조회 오류는 `error`로 따로 돌려주고 서버 로그에 남깁니다. 전에는 데이터 없음과 구분되지 않았습니다.
- `.env.example`에 남아 있던 실제 값(공공데이터 키, Azure 키·엔드포인트, Supabase 값)을 모두 비웠습니다.

## 2026-12-10 · Azure OpenAI 채팅 연결 확인, 답변 표시 다듬기

### 확인한 것

- `.env`의 엔드포인트를 `https://<resource>.openai.azure.com/openai/v1`로, 배포를 새 배포 이름으로 바꾸자 채팅이 동작했습니다. 코드는 바꾸지 않았고, v1 형식(`…/openai/v1/responses`)과 Responses API를 그대로 씁니다.
- 브라우저에서 두 질문으로 확인했습니다.
  - "이번 주말 대관령자연휴양림 빈방 알려줘": `findForest` → `searchVacancy` 순서로 도구를 부르고, 날짜를 12월 11일(금)–12일(토) 숙박으로 풀어 답했습니다. 숲나들e 계정 변수가 서버에 없어 빈방 조회는 "계정 미설정"으로 끝났습니다.
  - "유명산자연휴양림은 언제 붐벼?": `getForestStats`를 불러 "예약률 데이터 없음" 카드를 보여 줬습니다. 적재 스크립트를 아직 돌리지 않았기 때문입니다.

### 변경

- 채팅 답변의 `**굵게**`와 `` `코드` ``가 기호째 보이던 문제를 고쳤습니다(`components/chat/message-text.tsx`). 그 밖의 마크다운은 글자 그대로 둡니다.
- 프롬프트에 서식 규칙을 넣었습니다. 짧은 문단과 굵게만 쓰고, 기간은 "~" 대신 "–"로 씁니다. `not_configured` 같은 내부 코드나 변수 이름은 사용자에게 보여 주지 않습니다.
- `.env.example`에 들어가 있던 실제 API 키를 지웠습니다. 이 파일은 커밋 대상입니다.
- 테스트 2개 추가(총 36개)

## 2026-12-10 · 채팅 모델을 Azure OpenAI로 교체

### 변경

- AI Gateway는 결제 수단 등록이 필요해서 쓰지 않기로 했습니다. 대신 `@ai-sdk/azure`로 Azure OpenAI 배포를 직접 호출합니다(`lib/ai/model.ts`).
- 기본은 Responses API입니다. gpt-5.x와 codex 계열 배포는 Responses만 지원하기 때문입니다.
  - 날짜형 API 버전에 v1이 아닌 엔드포인트를 쓰는 기존 배포는 Chat Completions를 씁니다.
  - `AZURE_OPENAI_API_MODE`로 강제할 수 있습니다.
- 엔드포인트가 `/openai/v1`로 끝나면 주소를 그대로 쓰고 `api-version`을 붙이지 않습니다.
- 흔히 쓰는 변수 이름을 모두 받습니다.
  - 키: `AZURE_OPENAI_API_KEY`, `AZURE_API_KEY`
  - 엔드포인트: `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_BASE_URL`, `AZURE_RESOURCE_NAME`
  - 배포 이름: `AZURE_OPENAI_DEPLOYMENT`, `AZURE_OPENAI_DEPLOYMENT_NAME`, `AZURE_DEPLOYMENT_NAME`, `AZURE_OPENAI_MODEL` 등
- 채팅 오류를 원인별 문구로 보여 줍니다(인증 실패, 배포 없음, 한도 초과, 콘텐츠 필터). 서버 로그에는 요청 주소를 남깁니다. 키는 헤더로 보내므로 로그에 남지 않습니다.
- `lib/env.ts`에서 AI Gateway 관련 함수(`chatModel`, `isChatConfigured`)를 지웠습니다.
- 의존성 추가: `@ai-sdk/azure`

### 확인한 것

- 설정 값은 읽혔고 요청이 `https://<resource>.services.ai.azure.com/openai/v1/responses`로 갑니다.
- 두 가지 주소 형식으로 요청해 봤습니다. 둘 다 키 인증은 통과했지만 404가 났습니다.
  - v1 형식 `…/openai/v1/responses`: `DeploymentNotFound`. 이 리소스에 `gpt-5.3-codex`라는 OpenAI 배포가 없다는 응답입니다.
  - 배포 형식 `…/openai/deployments/gpt-5.3-codex/responses?api-version=2025-04-01-preview`: `Resource not found`
- 엔드포인트가 `/openai/v1`이면 v1 형식을 쓰도록 되돌렸습니다. `AZURE_OPENAI_URL_STYLE=deployment|v1`로 형식을 강제할 수 있습니다.
- 채팅 응답은 아직 확인하지 못했습니다. Foundry 배포 화면의 Target URI가 필요합니다.

## 2026-12-10 · 자연휴양림 빈방 찾기 서비스 첫 구현

### 추가

- **화면** (`app/page.tsx`)
  - "채팅으로 찾기"와 "직접 찾기" 두 탭을 둔 단일 페이지입니다.
  - 휴양림을 고르면 상세 시트가 열리고, 월별 예약률 차트와 숲나들e 예약 링크를 보여 줍니다.
- **대화형 채팅** (`app/api/chat/route.ts`, `lib/chat/tools.ts`, `components/chat/chat-panel.tsx`)
  - Vercel AI SDK 7과 AI Gateway를 씁니다. 기본 모델은 `anthropic/claude-sonnet-5.5`이고 `AI_MODEL`로 바꿀 수 있습니다.
  - 도구는 `findForest`, `searchVacancy`, `getForestStats` 세 가지입니다.
  - 오늘 날짜(KST)를 프롬프트에 넣어 "이번 주"를 오늘부터 일요일까지, "이번 주말"을 금·토 숙박으로 해석합니다.
  - 도구 결과는 텍스트와 함께 빈방 카드와 예약률 차트로 보여 줍니다.
  - AI Gateway 오류(결제 수단 미등록, 인증 실패, 한도 초과)는 원인을 알 수 있는 문구로 바꿔 보여 줍니다.
- **수동 필터** (`components/search/filter-search.tsx`, `app/api/vacancy/route.ts`)
  - 고를 수 있는 조건: 기간(이번 주, 이번 주말, 다음 주 또는 직접 입력), 시/도, 휴양림, 숙소·야영장, 인원
  - "빈방 찾기"를 누를 때만 숲나들e를 조회합니다.
- **빈방 조회** (`lib/vacancy/`)
  - `ForesttripClient`: 숲나들e 월별현황조회의 JSON 요청을 서버에서 재현합니다. `FORESTTRIP_ID`·`FORESTTRIP_PASSWORD`로 로그인하고, 로그인 시도를 10분에 3회로 제한합니다.
  - `searchVacancy`: 한 번에 최대 10곳, 동시 요청 3개로 조회하고 같은 휴양림·월은 5분 동안 캐시합니다. Supabase가 설정돼 있으면 `vacancy_cache` 테이블을 쓰고, 없으면 메모리를 씁니다.
  - 숲나들e 화면 스크립트와 같은 규칙으로 상태를 판정합니다(예약가능, 대기가능, 마감, 우선예약, 추첨, 휴무·공사).
  - 숲나들e는 이번 달부터 3개월까지만 조회합니다. 그 밖의 기간이나 계정 미설정은 실패 사유로 돌려줍니다.
- **휴양림 목록** (`lib/forests/forests.json`, `lib/forests/catalog.ts`)
  - 숲나들e에서 받은 전국 185곳(국립 48, 공립 127, 사립 10)입니다.
  - 국립은 공공데이터 `insttid`를 4자리로 0을 채우면 숲나들e 코드와 같습니다(예: `111` → `0111`).
- **월별 예약률** (`lib/occupancy/`, `scripts/backfill-reservations.ts`)
  - 산림청 국립자연휴양림 예약정보 API에서 2025-03 ~ 2026-02 데이터를 받아 `monthly_occupancy`에 저장하는 스크립트입니다.
  - 받은 페이지는 `.cache/forest-api/`에 저장해서 일일 한도에 걸려도 다음 실행 때 이어받습니다.
  - 예약률 = 예약된 객실·박 수 ÷ (객실 수 × 일수). 객실 수는 기간 중 한 번이라도 나온 객실 이름 수로 추정합니다.
  - 공립·사립은 공공데이터가 없어 "정보 없음"으로 표시합니다.
- **Supabase 스키마** (`supabase/migrations/20261210000000_init.sql`)
  - 테이블: `monthly_occupancy`, `vacancy_cache`, `backfill_progress`
  - RLS를 켜고, `monthly_occupancy`만 공개 읽기를 허용합니다.
- **환경 변수 예시** (`.env.example`)
- **테스트**: 날짜 해석, 상태 판정, 조회 서비스, 예약률 계산, 차트, 홈 화면 (28개)

### 변경

- `app/layout.tsx`
  - `lang="ko"`로 바꾸고 서비스 제목·설명을 넣었습니다.
  - 쓰지 않던 폰트(`Inter`, `Geist`)를 지웠습니다.
- `components/ui/spinner.tsx`: shadcn이 생성한 타입 오류를 고쳤습니다(`RiLoaderLine` props 타입 사용).
- `.gitignore`: `.cache/`를 추가하고 `.env.example`은 커밋되도록 했습니다.
- 의존성 추가: `ai`, `@ai-sdk/react`, `@supabase/supabase-js`, `zod`, shadcn 컴포넌트(card, badge, select, input, sheet, tabs, skeleton, alert, empty, scroll-area, field, textarea, separator, spinner, toggle-group)

### 설계와 달라진 점

- 숲나들e 로그인 세션은 Supabase(`foresttrip_session`)가 아니라 서버 인스턴스 메모리에 둡니다. 인스턴스마다 한 번씩 로그인합니다.
- 숲나들e 객실 목록 요청은 NetFunnel 대기열 키를 요구합니다. 대기열을 우회하지 않으므로 키 없이 거절되면 `netfunnel_required`로 실패하고, 화면에 숲나들e 월별현황 링크를 보여 줍니다.

### 알려진 제한과 확인하지 못한 것

- 숲나들e 로그인과 실시간 조회는 실제 계정으로 실행해 보지 않았습니다. 로그인 폼에 `signedVals`, `saltVals` 필드가 있는데, 이 값을 어떻게 만드는지 확인하지 못했습니다.
- NetFunnel 때문에 실시간 빈방 조회는 실패할 가능성이 큽니다.
- 채팅은 AI Gateway까지 요청이 가는 것을 확인했지만, Vercel 계정에 결제 수단이 없어 `customer_verification_required`(403)가 났습니다. 모델 응답은 아직 확인하지 못했습니다.
- 예약률 적재 스크립트는 실행하지 않았습니다. Supabase 마이그레이션도 적용되지 않았습니다.
