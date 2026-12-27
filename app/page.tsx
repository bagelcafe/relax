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

export default async function Home({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const query = searchParams ? await searchParams : {};
  const isEn = query.lang === "en";

  const copy = isEn
    ? {
        subtitle: "185 Recreational Forests in Korea · Real-time Foresttrip Vacancies",
        title: "Find This Month's Recreational Forest Vacancies",
        description:
          "Ask via chat or filter by date and region to find available stays this month. Select any forest to view its monthly occupancy rate over the past year.",
        noticesLabel: "Service notices",
        constraintSr: "Limitation: ",
        constraint: "Only the current month can be searched",
        officialSiteAria: "Foresttrip Official Site (opens in a new tab)",
        officialSite: "Foresttrip Official Site",
        tiktokLogin: "TikTok Login",
        tabChat: "Search by Chat",
        tabFilter: "Search by Filter",
        footerLabel: "Terms and policies",
        footerText:
          "Vacancy data is sourced from Foresttrip (foresttrip.go.kr), where bookings are made. Occupancy rates are estimates based on Korea Forest Service public reservation data.",
        terms: "Terms of Service",
        privacy: "Privacy Policy",
      }
    : {
        subtitle: "전국 자연휴양림 185곳 · 숲나들e 실시간 빈방",
        title: "숲나들e 자연휴양림 이번달 빈방 찾기",
        description:
          "이번 달 떠날 수 있는 휴양림을 채팅으로 묻거나 날짜와 지역을 직접 골라 찾으세요. 휴양림을 고르면 지난 1년의 월별 예약률도 볼 수 있습니다.",
        noticesLabel: "이용 안내",
        constraintSr: "제약 사항: ",
        constraint: "이번 달만 조회할 수 있습니다",
        officialSiteAria: "숲나들e 공식 사이트 (새 탭에서 열림)",
        officialSite: "숲나들e 공식 사이트",
        tiktokLogin: "TikTok 로그인",
        tabChat: "채팅으로 찾기",
        tabFilter: "직접 찾기",
        footerLabel: "약관 및 정책",
        footerText:
          "빈방 정보는 숲나들e(foresttrip.go.kr) 기준이며 예약은 숲나들e에서 진행합니다. 예약률은 산림청 국립자연휴양림 예약정보(공공데이터포털)로 계산한 추정치입니다.",
        terms: "이용약관 (Terms of Service)",
        privacy: "개인정보처리방침 (Privacy Policy)",
      };

  const tiktokHref = isEn ? "/tiktok?lang=en" : "/tiktok";

  return (
    <ForestDetailProvider>
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <header className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-4">
            <p className="text-muted-foreground">{copy.subtitle}</p>
            <nav aria-label="Language" className="flex shrink-0 items-center gap-2 text-xs">
              <a
                href="/"
                className={!isEn ? "font-semibold text-foreground underline underline-offset-4" : "text-muted-foreground hover:text-foreground"}
              >
                한국어
              </a>
              <span aria-hidden className="text-muted-foreground">
                |
              </span>
              <a
                href="/?lang=en"
                className={isEn ? "font-semibold text-foreground underline underline-offset-4" : "text-muted-foreground hover:text-foreground"}
              >
                English
              </a>
            </nav>
          </div>
          <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance break-keep">{copy.title}</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">{copy.description}</p>
          <ul className="flex flex-wrap gap-2 pt-1" aria-label={copy.noticesLabel}>
            <li className={PILL}>
              <RiCalendarCheckLine aria-hidden className="size-5 shrink-0" />
              <span>
                <span className="sr-only">{copy.constraintSr}</span>
                {copy.constraint}
              </span>
            </li>
            <li>
              <a
                href={FORESTTRIP_HOME}
                target="_blank"
                rel="noreferrer"
                aria-label={copy.officialSiteAria}
                className={`${PILL} transition-opacity hover:opacity-90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none`}
              >
                <RiGlobalLine aria-hidden className="size-5 shrink-0" />
                <span>{copy.officialSite}</span>
              </a>
            </li>
            <li>
              <a
                href={tiktokHref}
                className={`${PILL} transition-opacity hover:opacity-90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none`}
              >
                <RiTiktokLine aria-hidden className="size-5 shrink-0" />
                <span>{copy.tiktokLogin}</span>
              </a>
            </li>
          </ul>
        </header>

        <Tabs defaultValue="chat" className="flex flex-col gap-6">
          <TabsList className="group-data-horizontal/tabs:h-12 p-1">
            <TabsTrigger value="chat" className={TAB}>
              <RiChat3Line />
              {copy.tabChat}
            </TabsTrigger>
            <TabsTrigger value="filter" className={TAB}>
              <RiEqualizerLine />
              {copy.tabFilter}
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
          <p>{copy.footerText}</p>
          <nav aria-label={copy.footerLabel} className="flex shrink-0 items-center gap-3 text-xs">
            <a href="/terms.html" className="underline underline-offset-4 hover:text-foreground">
              {copy.terms}
            </a>
            <span aria-hidden>·</span>
            <a href="/privacy.html" className="underline underline-offset-4 hover:text-foreground">
              {copy.privacy}
            </a>
          </nav>
        </footer>
      </div>
    </ForestDetailProvider>
  );
}
