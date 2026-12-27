# 숲나들e 자연휴양림 이번달 빈방 찾기 (Forest-guide)

전국 자연휴양림 **185곳**의 **숲나들e** 실시간 빈방을 빠르게 조회하고, 지난 1년의 월별 예약률을 함께 확인할 수 있는 웹 서비스입니다.

- **서비스 URL:** https://forest-woad.vercel.app/
- **이용약관 (Terms of Service):** https://forest-woad.vercel.app/terms.html
- **개인정보처리방침 (Privacy Policy):** https://forest-woad.vercel.app/privacy.html

> 빈방 정보는 [숲나들e(foresttrip.go.kr)](https://www.foresttrip.go.kr/) 기준이며, 실제 예약은 숲나들e에서 진행합니다.  
> 예약률은 산림청 국립자연휴양림 예약정보(공공데이터포털)로 계산한 추정치입니다.

## 주요 기능

- **채팅으로 찾기**: 자연어 채팅으로 이번 달 떠날 수 있는 자연휴양림 빈방을 물어보고 추천받을 수 있습니다.
- **직접 찾기**: 날짜와 지역 등 조건을 직접 선택해 실시간 빈방을 조회할 수 있습니다.
- **휴양림 상세 & 월별 예약률**: 휴양림을 선택하면 상세 정보, 지도 위치, 지난 1년간의 월별 예약률 차트를 확인할 수 있습니다.
- **TikTok 계정 연결 (`/tiktok`)**: TikTok Login Kit을 통해 계정을 연결하고 콘텐츠 게시 흐름을 연동할 수 있습니다.

## 유의사항

- 현재 **이번 달**의 빈방만 조회할 수 있습니다.
- 이용약관 및 개인정보처리방침은 로그인 없이 홈페이지 하단 링크에서 언제든 확인할 수 있습니다.

## 기술 스택

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · shadcn/ui · Supabase · Bun · Vitest · Playwright

## 시작하기

```bash
bun install
bun dev
```

[http://localhost:3000](http://localhost:3000)에서 로컬 개발 서버를 확인할 수 있습니다.

## 주요 스크립트

| 명령어 | 설명 |
|---|---|
| `bun dev` | 개발 서버 실행 |
| `bun run build` | 프로덕션 빌드 |
| `bun start` | 프로덕션 서버 실행 |
| `bun run lint` | ESLint 실행 |
| `bun run typecheck` | `tsc --noEmit` 타입 검사 |
| `bun run test` | Vitest 단위/컴포넌트 테스트 1회 실행 |
| `bun run test:watch` | Vitest watch 모드 |
| `bun run test:e2e` | Playwright E2E 테스트 실행 |

## 테스트

- **단위·컴포넌트**: Vitest + Testing Library (`vitest.config.mts`, `vitest.setup.ts`). 소스 파일 옆에 `*.test.ts(x)`로 배치합니다.
- **E2E**: Playwright (`playwright.config.ts`, `e2e/*.spec.ts`). `webServer`가 `bun run dev`를 자동으로 실행합니다.
  - 브라우저가 이미 설치된 환경에서는 `PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium bun run test:e2e`처럼 경로를 지정할 수 있습니다.
