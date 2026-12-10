import { RiChat3Line, RiEqualizerLine } from "@remixicon/react";

import { ChatPanel } from "@/components/chat/chat-panel";
import { ForestDetailProvider } from "@/components/forest/forest-detail";
import { FilterSearch } from "@/components/search/filter-search";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function Home() {
  return (
    <ForestDetailProvider>
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <header className="flex flex-col gap-2">
          <p className="text-muted-foreground">전국 자연휴양림 185곳 · 숲나들e 실시간 빈방</p>
          <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance">숲빈방</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            이번 주 떠날 수 있는 휴양림을 채팅으로 묻거나 날짜와 지역을 직접 골라 찾으세요. 휴양림을 고르면 지난 1년의 월별 예약률도 볼 수 있습니다.
          </p>
        </header>

        <Tabs defaultValue="chat" className="flex flex-col gap-6">
          <TabsList>
            <TabsTrigger value="chat">
              <RiChat3Line />
              채팅으로 찾기
            </TabsTrigger>
            <TabsTrigger value="filter">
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

        <footer className="mt-auto border-t pt-4 text-muted-foreground">
          빈방 정보는 숲나들e(foresttrip.go.kr) 기준이며 예약은 숲나들e에서 진행합니다. 예약률은 산림청 국립자연휴양림 예약정보(공공데이터포털)로 계산한 추정치입니다.
        </footer>
      </div>
    </ForestDetailProvider>
  );
}
