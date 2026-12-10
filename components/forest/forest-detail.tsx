"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { RiExternalLinkLine } from "@remixicon/react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { FOREST_TYPE_LABEL, SIDO, foresttripMonthUrl, getForest } from "@/lib/forests/catalog";
import type { ForestStats } from "@/lib/occupancy/repository";

import { ForestInfoSection } from "./forest-info";
import { OccupancyChart, OccupancyUnavailable, OccupancySkeleton } from "./occupancy-chart";

type ForestDetailContext = { openForest: (forestId: string) => void };

const Context = createContext<ForestDetailContext | null>(null);

export function useForestDetail() {
  const value = useContext(Context);
  if (!value) throw new Error("useForestDetail must be used inside <ForestDetailProvider>");
  return value;
}

/** Hosts the forest detail sheet so any result card (chat or filter) can open it. */
export function ForestDetailProvider({ children }: { children: React.ReactNode }) {
  const [forestId, setForestId] = useState<string | null>(null);
  const openForest = useCallback((id: string) => setForestId(id), []);
  const value = useMemo(() => ({ openForest }), [openForest]);

  return (
    <Context.Provider value={value}>
      {children}
      <Sheet open={forestId !== null} onOpenChange={(open) => !open && setForestId(null)}>
        <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-lg">
          {forestId && <ForestDetailBody key={forestId} forestId={forestId} />}
        </SheetContent>
      </Sheet>
    </Context.Provider>
  );
}

function ForestDetailBody({ forestId }: { forestId: string }) {
  const forest = getForest(forestId);
  const [stats, setStats] = useState<ForestStats | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/forests/${encodeURIComponent(forestId)}/stats`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(setStats)
      .catch((error) => {
        if (error.name !== "AbortError") setFailed(true);
      });
    return () => controller.abort();
  }, [forestId]);

  if (!forest) return null;

  return (
    <>
      <SheetHeader className="gap-2 border-b p-6">
        <div className="flex items-center gap-2">
          <Badge variant={forest.type === "national" ? "default" : "secondary"}>{FOREST_TYPE_LABEL[forest.type]}</Badge>
          <span className="text-muted-foreground">
            {SIDO[forest.sido]} · {forest.city}
          </span>
        </div>
        <SheetTitle className="font-heading text-xl">{forest.name}</SheetTitle>
        <SheetDescription>예약은 숲나들e에서 진행합니다. 이 서비스는 빈방 정보만 보여 줍니다.</SheetDescription>
        <a
          className={buttonVariants({ size: "sm", className: "mt-2 w-fit" })}
          href={foresttripMonthUrl()}
          target="_blank"
          rel="noopener noreferrer"
        >
          숲나들e에서 예약하기
          <RiExternalLinkLine data-icon="inline-end" />
        </a>
      </SheetHeader>

      <ForestInfoSection forestId={forestId} />

      <section className="flex flex-col gap-4 p-6" aria-labelledby="occupancy-title">
        <div className="flex flex-col gap-1">
          <h3 id="occupancy-title" className="font-heading text-sm font-semibold">
            월별 평균 예약률
          </h3>
          <p className="text-muted-foreground">2025년 3월 – 2026년 2월 · 산림청 국립자연휴양림 예약정보 기준 추정치</p>
        </div>
        {failed ? (
          <OccupancyUnavailable reason="error" />
        ) : !stats ? (
          <OccupancySkeleton />
        ) : stats.status === "ok" ? (
          <OccupancyChart stats={stats} />
        ) : (
          <OccupancyUnavailable reason={stats.reason} />
        )}
      </section>
    </>
  );
}
