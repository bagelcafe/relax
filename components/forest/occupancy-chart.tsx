"use client";

import { useState } from "react";
import { RiBarChart2Line } from "@remixicon/react";

import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { todayInSeoul } from "@/lib/dates";
import type { MonthlyOccupancy } from "@/lib/occupancy/compute";
import type { ForestStats } from "@/lib/occupancy/repository";
import { cn } from "@/lib/utils";

const percent = (value: number) => `${Math.round(value * 100)}%`;
const monthLabel = (yyyymm: string) => `${Number(yyyymm.slice(4, 6))}월`;
const longMonth = (yyyymm: string) => `${yyyymm.slice(0, 4)}년 ${Number(yyyymm.slice(4, 6))}월`;

type OkStats = Extract<ForestStats, { status: "ok" }>;

/** Single-series bar chart: 12 months of estimated occupancy. The calendar month matching today is emphasized. */
export function OccupancyChart({ stats }: { stats: OkStats }) {
  const [active, setActive] = useState<MonthlyOccupancy | null>(null);
  const [showTable, setShowTable] = useState(false);
  const currentMonth = todayInSeoul().slice(5, 7);
  const max = Math.max(0.25, ...stats.months.map((m) => m.rate));
  const scaleMax = Math.ceil(max * 4) / 4; // round up to 25% steps
  const focus = active ?? stats.months.find((m) => m.yearMonth.slice(4, 6) === currentMonth) ?? stats.peak;

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1 border p-3">
          <dt className="text-muted-foreground">12개월 평균</dt>
          <dd className="font-heading text-2xl font-semibold tabular-nums">{percent(stats.average)}</dd>
        </div>
        <div className="flex flex-col gap-1 border p-3">
          <dt className="text-muted-foreground">가장 붐빈 달</dt>
          <dd className="font-heading text-2xl font-semibold tabular-nums">
            {monthLabel(stats.peak.yearMonth)} <span className="text-base text-muted-foreground">{percent(stats.peak.rate)}</span>
          </dd>
        </div>
      </dl>

      <p className="min-h-10 text-sm" aria-live="polite">
        <span className="font-medium">{longMonth(focus.yearMonth)}</span> 예약률 <span className="font-semibold tabular-nums">{percent(focus.rate)}</span>
        <span className="text-muted-foreground">
          {" "}
          · 주말(금·토) {percent(focus.weekendRate)} · 예약 {focus.bookedNights.toLocaleString()}박 / 객실 {focus.roomCount}개
        </span>
      </p>

      <div className="relative" role="img" aria-label={`월별 예약률 막대 차트. 평균 ${percent(stats.average)}, 최고 ${longMonth(stats.peak.yearMonth)} ${percent(stats.peak.rate)}`}>
        <div className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between" aria-hidden>
          {[1, 0.5, 0].map((t) => (
            <div key={t} className="flex items-center gap-2">
              <span className="w-8 text-right text-[10px] text-muted-foreground tabular-nums">{percent(scaleMax * t)}</span>
              <div className="h-px flex-1 bg-border/60" />
            </div>
          ))}
        </div>
        <ol className="relative ml-10 grid h-48 grid-cols-12 items-end gap-0.5 pb-6" onMouseLeave={() => setActive(null)}>
          {stats.months.map((m) => {
            const highlighted = m.yearMonth.slice(4, 6) === currentMonth;
            const isActive = active?.yearMonth === m.yearMonth;
            return (
              <li key={m.yearMonth} className="relative flex h-full flex-col justify-end">
                <button
                  type="button"
                  className="group flex h-full w-full flex-col justify-end outline-none"
                  onMouseEnter={() => setActive(m)}
                  onFocus={() => setActive(m)}
                  onBlur={() => setActive(null)}
                  aria-label={`${longMonth(m.yearMonth)} 예약률 ${percent(m.rate)}`}
                >
                  <span
                    className={cn(
                      "block w-full rounded-t-[4px] transition-opacity group-focus-visible:ring-2 group-focus-visible:ring-ring",
                      highlighted ? "bg-primary" : "bg-primary/45",
                      active && !isActive && "opacity-50",
                    )}
                    style={{ height: `${Math.max(1, (m.rate / scaleMax) * 100)}%` }}
                  />
                </button>
                <span
                  className={cn(
                    "absolute -bottom-5 w-full text-center text-[10px] tabular-nums",
                    highlighted ? "font-semibold text-foreground" : "text-muted-foreground",
                  )}
                >
                  {Number(m.yearMonth.slice(4, 6))}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      <p className="text-muted-foreground">진한 막대는 이번 달과 같은 달입니다. 막대에 마우스를 올리면 자세한 값이 나옵니다.</p>

      <div>
        <Button variant="ghost" size="sm" onClick={() => setShowTable((v) => !v)} aria-expanded={showTable}>
          {showTable ? "표 닫기" : "표로 보기"}
        </Button>
        {/* w-full only while visible: combined with sr-only it widens the hidden table and adds a horizontal scrollbar. */}
        <table className={cn("text-left tabular-nums", showTable ? "mt-2 w-full" : "sr-only")}>
          <caption className="sr-only">월별 예약률</caption>
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-1 font-normal">월</th>
              <th className="py-1 text-right font-normal">예약률</th>
              <th className="py-1 text-right font-normal">주말</th>
              <th className="py-1 text-right font-normal">예약 박수</th>
            </tr>
          </thead>
          <tbody>
            {stats.months.map((m) => (
              <tr key={m.yearMonth} className="border-t">
                <td className="py-1">{longMonth(m.yearMonth)}</td>
                <td className="py-1 text-right">{percent(m.rate)}</td>
                <td className="py-1 text-right">{percent(m.weekendRate)}</td>
                <td className="py-1 text-right">{m.bookedNights.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const UNAVAILABLE_TEXT: Record<string, { title: string; description: string }> = {
  not_national: {
    title: "정보 없음",
    description: "공공데이터는 국립자연휴양림만 제공합니다. 공립·사립 휴양림은 예약률 기록이 없습니다.",
  },
  no_data: {
    title: "정보 없음",
    description: "공공데이터에 2025년 3월 – 2026년 2월 예약 기록이 없는 휴양림입니다.",
  },
  not_configured: {
    title: "데이터베이스가 연결되지 않았습니다",
    description: "NEXT_PUBLIC_SUPABASE_URL과 Supabase 키를 설정해야 예약률을 볼 수 있습니다.",
  },
  unknown_forest: { title: "휴양림을 찾을 수 없습니다", description: "목록에 없는 휴양림입니다." },
  error: { title: "예약률을 불러오지 못했습니다", description: "잠시 후 다시 열어 주세요." },
};

export function OccupancyUnavailable({ reason }: { reason: string }) {
  const text = UNAVAILABLE_TEXT[reason] ?? UNAVAILABLE_TEXT.error;
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <RiBarChart2Line />
        </EmptyMedia>
        <EmptyTitle>{text.title}</EmptyTitle>
        <EmptyDescription>{text.description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

export function OccupancySkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy>
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>
      <Skeleton className="h-48" />
    </div>
  );
}
