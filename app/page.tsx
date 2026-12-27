import { RiCalendarCheckLine, RiChat3Line, RiEqualizerLine, RiGlobalLine, RiTiktokLine } from "@remixicon/react";

import { ChatPanel } from "@/components/chat/chat-panel";
import { ForestDetailProvider } from "@/components/forest/forest-detail";
import { FilterSearch } from "@/components/search/filter-search";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FORESTTRIP_HOME } from "@/lib/forests/catalog";

/** Larger tab buttons for the two ways to search. */
const TAB = "gap-2 px-5 text-sm [&_svg:not([class*='size-'])]:size-5";

/** Rounded purple pill with a leading icon, used for the notices under the title. */
const PILL =
  "inline-flex items-center gap-3 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground";

export default function Home() {
  return (
    <ForestDetailProvider>
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <header className="flex flex-col gap-2">
          <p className="text-muted-foreground">전국 자연휴양림 185곳 · 숲나들e 실시간 빈방</p>
          <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance break-keep">숲나들e 자연휴양림 이번달 빈방 찾기</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            이번 달 떠날 수 있는 휴양림을 채팅으로 묻거나 날짜와 지역을 직접 골라 찾으세요. 휴양림을 고르면 지난 1년의 월별 예약률도 볼 수 있습니다.
          </p>
          <ul className="flex flex-wrap gap-2 pt-1" aria-label="이용 안내">
            <li className={PILL}>
              <RiCalendarCheckLine aria-hidden className="size-5 shrink-0" />
              <span>
                <span className="sr-only">제약 사항: </span>이번 달만 조회할 수 있습니다
              </span>
            </li>
            <li>
              <a
                href={FORESTTRIP_HOME}
                target="_blank"
                rel="noreferrer"
                aria-label="숲나들e 공식 사이트 (새 탭에서 열림)"
                className={`${PILL} transition-opacity hover:opacity-90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none`}
              >
                <RiGlobalLine aria-hidden className="size-5 shrink-0" />
                <span>숲나들e 공식 사이트</span>
              </a>
            </li>
            <li>
              <a
                href="/tiktok"
                className={`${PILL} transition-opacity hover:opacity-90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none`}
              >
                <RiTiktokLine aria-hidden className="size-5 shrink-0" />
                <span>TikTok 로그인</span>
              </a>
            </li>
          </ul>
        </header>

        <Tabs defaultValue="chat" className="flex flex-col gap-6">
          <TabsList className="group-data-horizontal/tabs:h-12 p-1">
            <TabsTrigger value="chat" className={TAB}>
              <RiChat3Line />
              채팅으로 찾기
            </TabsTrigger>
            <TabsTrigger value="filter" className={TAB}>
              <RiEqualizerLine />
              직접 찾기
            </TabsTrigger>
          </TabsList>
          <TabsContent value="chat">
            <ChatPanel />
          </TabsContent>
          <TabsContent value="filter">
            <FilterSearch />
          </TabsContent>
        </Tabs>

        <footer className="mt-auto flex flex-col gap-2 border-t pt-4 text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            빈방 정보는 숲나들e(foresttrip.go.kr) 기준이며 예약은 숲나들e에서 진행합니다. 예약률은 산림청 국립자연휴양림 예약정보(공공데이터포털)로 계산한 추정치입니다.
          </p>
          <nav aria-label="약관 및 정책" className="flex shrink-0 items-center gap-3 text-xs">
            <a href="/terms.html" className="underline underline-offset-4 hover:text-foreground">
              이용약관 (Terms of Service)
            </a>
            <span aria-hidden>·</span>
            <a href="/privacy.html" className="underline underline-offset-4 hover:text-foreground">
              개인정보처리방침 (Privacy Policy)
            </a>
          </nav>
        </footer>
      </div>
    </ForestDetailProvider>
  );
}
