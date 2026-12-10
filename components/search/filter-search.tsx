"use client";

import { useMemo, useState } from "react";
import { RiBarChart2Line, RiSearchLine } from "@remixicon/react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useForestDetail } from "@/components/forest/forest-detail";
import { VacancyResults } from "@/components/forest/vacancy-results";
import {
  addDays,
  clampRange,
  rangeLength,
  thisMonthWindow,
  thisWeek,
  thisWeekend,
  nextWeekend,
  todayInSeoul,
  type DateRange,
} from "@/lib/dates";
import { FOREST_TYPE_LABEL, SIDO, SIDO_CODES, forestsInSido, type SidoCode } from "@/lib/forests/catalog";
import { readJson } from "@/lib/http";
import { DEFAULT_PEOPLE, MAX_RANGE_DAYS } from "@/lib/vacancy/schema";
import type { FacilityCategory, VacancyResult } from "@/lib/vacancy/types";

const ALL_FORESTS = "all";

function nextWeek(today: string): DateRange {
  const { end: sunday } = thisWeek(today);
  return { start: addDays(sunday, 1), end: addDays(sunday, 7) };
}

export function FilterSearch() {
  const { openForest } = useForestDetail();
  const today = todayInSeoul();
  const monthWindow = thisMonthWindow(today);
  const monthEndLabel = `${Number(monthWindow.end.slice(5, 7))}월 ${Number(monthWindow.end.slice(8))}일까지`;
  const [range, setRange] = useState<DateRange>(() => clampRange(thisWeek(today), monthWindow) ?? monthWindow);
  const [sido, setSido] = useState<SidoCode>("2");
  const [forestId, setForestId] = useState<string>(ALL_FORESTS);
  const [category, setCategory] = useState<FacilityCategory>("lodging");
  const [people, setPeople] = useState(String(DEFAULT_PEOPLE));
  const [state, setState] = useState<
    { status: "idle" } | { status: "loading" } | { status: "error"; message: string } | { status: "done"; result: VacancyResult }
  >({ status: "idle" });

  const sidoForests = useMemo(() => forestsInSido(sido), [sido]);
  const sidoItems = SIDO_CODES.map((code) => ({ value: code, label: SIDO[code] }));
  const forestItems = [
    { value: ALL_FORESTS, label: `${SIDO[sido]} 전체 (최대 10곳)` },
    ...sidoForests.map((f) => ({ value: f.id, label: `[${FOREST_TYPE_LABEL[f.type]}] ${f.name}` })),
  ];
  // Presets are cut to this month; one that falls entirely in next month is disabled.
  const presets = [
    { label: "이번 주", range: clampRange(thisWeek(today), monthWindow) },
    { label: "이번 주말", range: clampRange(thisWeekend(today), monthWindow) },
    { label: "다음 주", range: clampRange(nextWeek(today), monthWindow) },
    { label: "다음 주말", range: clampRange(nextWeekend(today), monthWindow) },
  ];
  const rangeError =
    range.end < range.start
      ? "종료일이 시작일보다 빠릅니다."
      : range.start < monthWindow.start || range.end > monthWindow.end
        ? `이번 달(${monthEndLabel})만 조회할 수 있습니다.`
        : rangeLength(range) > MAX_RANGE_DAYS
          ? `한 번에 최대 ${MAX_RANGE_DAYS}일까지 조회할 수 있습니다.`
          : null;

  async function search(event: React.FormEvent) {
    event.preventDefault();
    if (rangeError) return;
    setState({ status: "loading" });
    try {
      const response = await fetch("/api/vacancy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          start: range.start,
          end: range.end,
          ...(forestId === ALL_FORESTS ? { sido } : { forestIds: [forestId] }),
          category,
          ...(people ? { people: Number(people) } : {}),
        }),
      });
      setState({ status: "done", result: await readJson<VacancyResult>(response) });
    } catch (error) {
      setState({ status: "error", message: error instanceof Error ? error.message : "조회에 실패했습니다." });
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[20rem_1fr] lg:items-start">
      <form onSubmit={search} className="flex flex-col gap-5 border p-4 lg:sticky lg:top-6" aria-label="빈방 조건">
        <FieldGroup>
          <Field>
            <FieldLabel>기간 (숙박일)</FieldLabel>
            <div className="flex flex-wrap gap-1.5">
              {presets.map((p) => {
                const presetRange = p.range;
                const selected = presetRange !== null && presetRange.start === range.start && presetRange.end === range.end;
                return (
                  <Button
                    key={p.label}
                    type="button"
                    size="sm"
                    variant={selected ? "default" : "outline"}
                    aria-pressed={selected}
                    disabled={presetRange === null}
                    title={presetRange === null ? "다음 달이라 조회할 수 없습니다" : undefined}
                    onClick={() => presetRange && setRange(presetRange)}
                  >
                    {p.label}
                  </Button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input
                type="date"
                aria-label="시작일"
                value={range.start}
                min={monthWindow.start}
                max={monthWindow.end}
                onChange={(e) => e.target.value && setRange((r) => ({ ...r, start: e.target.value }))}
              />
              <Input
                type="date"
                aria-label="종료일"
                value={range.end}
                min={range.start}
                max={monthWindow.end}
                onChange={(e) => e.target.value && setRange((r) => ({ ...r, end: e.target.value }))}
                aria-invalid={Boolean(rangeError)}
              />
            </div>
            {rangeError && <p className="text-destructive">{rangeError}</p>}
          </Field>

          <Field>
            <FieldLabel>지역</FieldLabel>
            <Select
              items={sidoItems}
              value={sido}
              onValueChange={(value) => {
                if (!value) return;
                setSido(value as SidoCode);
                setForestId(ALL_FORESTS);
              }}
            >
              <SelectTrigger className="w-full" aria-label="지역">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sidoItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field>
            <FieldLabel>휴양림</FieldLabel>
            <Select items={forestItems} value={forestId} onValueChange={(value) => value && setForestId(value)}>
              <SelectTrigger className="w-full" aria-label="휴양림">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {forestItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {forestId !== ALL_FORESTS && (
              <Button type="button" variant="link" size="sm" className="w-fit px-0" onClick={() => openForest(forestId)}>
                <RiBarChart2Line data-icon="inline-start" />
                이 휴양림 정보와 예약률 보기
              </Button>
            )}
          </Field>

          <Field>
            <FieldLabel>시설</FieldLabel>
            <ToggleGroup
              variant="outline"
              value={[category]}
              onValueChange={(value) => value[0] && setCategory(value[0] as FacilityCategory)}
              aria-label="시설"
            >
              <ToggleGroupItem value="lodging">숙소</ToggleGroupItem>
              <ToggleGroupItem value="camping">야영장</ToggleGroupItem>
            </ToggleGroup>
          </Field>

          <Field>
            <FieldLabel htmlFor="people">인원</FieldLabel>
            <Input
              id="people"
              type="number"
              inputMode="numeric"
              min={1}
              max={20}
              placeholder="제한 없음"
              value={people}
              onChange={(e) => setPeople(e.target.value)}
              aria-describedby="people-help"
            />
            <FieldDescription id="people-help">
              기본 {DEFAULT_PEOPLE}명입니다. 이 인원이 묵을 수 있는 객실만 보여 주고, 비우면 인원 제한 없이 찾습니다.
            </FieldDescription>
          </Field>
        </FieldGroup>

        <Button type="submit" size="lg" disabled={state.status === "loading" || Boolean(rangeError)}>
          {state.status === "loading" ? <Spinner data-icon="inline-start" /> : <RiSearchLine data-icon="inline-start" />}
          빈방 찾기
        </Button>
        <p className="text-muted-foreground">조회 버튼을 누를 때만 숲나들e에서 실시간 정보를 가져옵니다.</p>
      </form>

      <section aria-live="polite" aria-busy={state.status === "loading"} className="flex min-w-0 flex-col gap-3">
        {state.status === "idle" && (
          <div className="flex flex-col gap-1 border border-dashed p-8 text-center">
            <p className="font-heading text-base font-semibold">조건을 고르고 빈방 찾기를 눌러 주세요</p>
            <p className="text-muted-foreground">전국 185곳(국립·공립·사립) 휴양림 가운데에서 찾습니다.</p>
          </div>
        )}
        {state.status === "loading" && (
          <>
            <Skeleton className="h-5 w-64" />
            <Skeleton className="h-40" />
            <Skeleton className="h-40" />
          </>
        )}
        {state.status === "error" && (
          <Alert variant="destructive">
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
        )}
        {state.status === "done" && <VacancyResults result={state.result} />}
      </section>
    </div>
  );
}
