"use client";

import {
  RiAlertLine,
  RiArrowDownSLine,
  RiArrowRightSLine,
  RiArrowUpSLine,
  RiExternalLinkLine,
  RiTentLine,
} from "@remixicon/react";
import Image from "next/image";
import { useId, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { eachDate, formatKoreanDate, formatRange } from "@/lib/dates";
import { FOREST_TYPE_LABEL, SIDO, foresttripMonthUrl } from "@/lib/forests/catalog";
import { DAY_STATUS_LABEL } from "@/lib/vacancy/status";
import { RESULT_SORT_LABEL, groupRooms, priceRange, sortForests, type ResultSort, type RoomGroup } from "@/lib/vacancy/group";
import { FAILURE_LABEL, formatNightPrice, formatWon } from "@/lib/vacancy/labels";
import type { ForestVacancy, VacancyFailureReason, VacancyResult } from "@/lib/vacancy/types";
import { cn } from "@/lib/utils";

import { useForestDetail } from "./forest-detail";

function minutesAgo(iso: string) {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return minutes === 0 ? "방금" : `${minutes}분 전`;
}

export function VacancyResults({ result, compact = false }: { result: VacancyResult; compact?: boolean }) {
  const dates = eachDate(result.query.range);
  const withRooms = result.forests.filter((f) => f.availableDates.length > 0);
  const checkedNoRooms = result.forests.length - withRooms.length;
  const [sort, setSort] = useState<ResultSort>("national");
  const sorted = sortForests(withRooms, sort, dates);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted-foreground">
        {formatRange(result.query.range)}
        {result.query.people ? ` · ${result.query.people}인 이상 객실` : " · 인원 제한 없음"} · 휴양림 {result.forests.length}곳 확인, 빈방
        있는 곳 {withRooms.length}곳
        {checkedNoRooms > 0 && ` · ${checkedNoRooms}곳은 마감`}
      </p>

      {result.forests.some((f) => f.stale) && (
        <p className="text-muted-foreground">
          저장해 둔 결과를 먼저 보여 줍니다. 최신 정보는 뒤에서 확인하고 있으며, 잠시 후 다시 찾으면 반영됩니다.
        </p>
      )}

      {withRooms.length > 1 && (
        <ToggleGroup
          variant="outline"
          size="sm"
          value={[sort]}
          onValueChange={(value) => value[0] && setSort(value[0] as ResultSort)}
          aria-label="결과 정렬"
        >
          {(Object.keys(RESULT_SORT_LABEL) as ResultSort[]).map((key) => (
            <ToggleGroupItem key={key} value={key}>
              {RESULT_SORT_LABEL[key]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}

      {sorted.map((forest) => (
        <ForestVacancyCard key={forest.forestId} forest={forest} dates={dates} compact={compact} />
      ))}

      {result.forests.length > 0 && withRooms.length === 0 && (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <RiTentLine />
            </EmptyMedia>
            <EmptyTitle>이 기간에는 빈방이 없습니다</EmptyTitle>
            <EmptyDescription>날짜를 바꾸거나 다른 지역을 찾아보세요. 대기 신청은 숲나들e에서 할 수 있습니다.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      <FailureNotice failures={result.failures} />

      {result.truncated > 0 && (
        <p className="text-muted-foreground">
          원 사이트 부하를 줄이려고 한 번에 10곳까지만 확인합니다. 나머지 {result.truncated}곳은 휴양림을 골라 다시 찾아 주세요.
        </p>
      )}
    </div>
  );
}

function ForestVacancyCard({ forest, dates, compact }: { forest: ForestVacancy; dates: string[]; compact: boolean }) {
  const { openForest } = useForestDetail();
  const [open, setOpen] = useState(false);
  const tableId = useId();
  const groups = groupRooms(forest.rooms, dates);
  const price = priceRange(forest.rooms, dates);
  const photoSize = compact ? 48 : 72;

  return (
    <Card size={compact ? "sm" : "default"}>
      <CardHeader>
        <div className="flex min-w-0 items-start gap-3">
          {forest.photo && (
            <Image
              src={forest.photo}
              alt=""
              width={photoSize}
              height={photoSize}
              className="shrink-0 object-cover"
              style={{ width: photoSize, height: photoSize }}
            />
          )}
          <div className="flex min-w-0 flex-col gap-1">
            <CardTitle className="font-heading text-base">{forest.forestName}</CardTitle>
            <CardDescription className="flex flex-wrap items-center gap-1.5">
              <Badge variant={forest.forestType === "national" ? "default" : "secondary"}>{FOREST_TYPE_LABEL[forest.forestType]}</Badge>
              {SIDO[forest.sido]} · {forest.city} · {minutesAgo(forest.fetchedAt)} 기준
            </CardDescription>
            <p className="tabular-nums">
              {price && <span className="font-medium">1박 {formatWon(price.min)}부터 · </span>}
              빈방 {groups.length}종 {forest.rooms.length}실
            </p>
          </div>
        </div>
        <CardAction>
          <Button variant="outline" size="sm" onClick={() => openForest(forest.forestId)}>
            휴양림 정보
            <RiArrowRightSLine data-icon="inline-end" />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-1.5" aria-label="빈방 있는 날짜">
          {forest.availableDates.map((d) => (
            <Badge key={d} variant="outline">
              {formatKoreanDate(d)}
            </Badge>
          ))}
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="w-fit"
          aria-expanded={open}
          aria-controls={tableId}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "객실 접기" : `객실 보기 (${groups.length}종)`}
          {open ? <RiArrowUpSLine data-icon="inline-end" /> : <RiArrowDownSLine data-icon="inline-end" />}
        </Button>
        {open && (
          <div id={tableId} className="overflow-x-auto">
            <table className="w-full min-w-max text-left">
              <caption className="sr-only">{forest.forestName} 객실 유형별 빈방 수</caption>
              <thead>
                <tr className="text-muted-foreground">
                  <th className="py-1 pr-3 font-normal">객실 유형</th>
                  {dates.map((d) => (
                    <th key={d} className="px-1 py-1 text-center font-normal tabular-nums">
                      {formatKoreanDate(d).replace(/^\d+월 /, "")}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groups.map((group) => (
                  <RoomGroupRow key={group.key} group={group} dates={dates} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function RoomGroupRow({ group, dates }: { group: RoomGroup; dates: string[] }) {
  const names = group.rooms.map((r) => r.name);
  const shownNames = names.slice(0, 3).join(", ") + (names.length > 3 ? ` 외 ${names.length - 3}` : "");
  const price = formatNightPrice(group.price);

  return (
    <tr className="border-t align-top">
      <th scope="row" className="max-w-64 py-1.5 pr-3 font-normal whitespace-normal">
        <span className="font-medium">
          {group.kind}
          {group.capacity ? ` · 최대 ${group.capacity}인` : ""}
        </span>
        <span className="text-muted-foreground">
          {" "}
          {group.area ? `· ${group.area} ` : ""}· {group.rooms.length}실{group.petFriendly ? " · 반려견" : ""}
        </span>
        {price && <span className="block tabular-nums">{price}</span>}
        <span className="block text-muted-foreground">{shownNames}</span>
      </th>
      {dates.map((d) => (
        <td key={d} className="px-1 py-1.5 text-center">
          <NightMark night={group.nights[d]} />
        </td>
      ))}
    </tr>
  );
}

/** Status is shown as a word or a room count, never as color alone. */
function NightMark({ night }: { night: RoomGroup["nights"][string] }) {
  const { open, status } = night;
  return (
    <span
      className={cn(
        "inline-block min-w-12 px-1.5 py-0.5 text-[11px] tabular-nums",
        status === "available" && "bg-primary text-primary-foreground",
        status === "waitlist" && "border border-primary/50 text-foreground",
        status !== "available" && status !== "waitlist" && "text-muted-foreground",
      )}
    >
      {open > 0 ? `${open}실` : DAY_STATUS_LABEL[status]}
    </span>
  );
}

function FailureNotice({ failures }: { failures: VacancyResult["failures"] }) {
  if (failures.length === 0) return null;
  const byReason = new Map<VacancyFailureReason, string[]>();
  for (const f of failures) byReason.set(f.reason, [...(byReason.get(f.reason) ?? []), f.forestName]);

  return (
    <Alert>
      <RiAlertLine />
      <AlertTitle>{failures.length}곳은 실시간 정보를 확인하지 못했습니다</AlertTitle>
      <AlertDescription className="flex flex-col gap-2">
        {[...byReason].map(([reason, names]) => (
          <p key={reason}>
            {FAILURE_LABEL[reason]} <span className="text-muted-foreground">({names.slice(0, 5).join(", ")}{names.length > 5 ? ` 외 ${names.length - 5}곳` : ""})</span>
          </p>
        ))}
        <a
          className={buttonVariants({ variant: "outline", size: "sm", className: "w-fit" })}
          href={foresttripMonthUrl()}
          target="_blank"
          rel="noopener noreferrer"
        >
          숲나들e 월별현황에서 직접 확인
          <RiExternalLinkLine data-icon="inline-end" />
        </a>
      </AlertDescription>
    </Alert>
  );
}
