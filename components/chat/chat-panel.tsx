"use client";

import { useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { RiArrowUpLine, RiStopLine } from "@remixicon/react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { MessageText } from "@/components/chat/message-text";
import { useForestDetail } from "@/components/forest/forest-detail";
import { OccupancyChart, OccupancyUnavailable } from "@/components/forest/occupancy-chart";
import { VacancyResults } from "@/components/forest/vacancy-results";
import type { ChatMessage } from "@/lib/chat/tools";
import { cn } from "@/lib/utils";

const SUGGESTIONS = ["이번 주 강원도 빈방 있어?", "이번 주말 대관령자연휴양림 빈방 알려줘", "다음 주 제주 휴양림 4인 숙소", "유명산자연휴양림은 언제 붐벼?"];

export function ChatPanel() {
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, stop, error } = useChat<ChatMessage>({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
  });
  const busy = status === "submitted" || status === "streaming";
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, status]);

  function submit(text: string) {
    const value = text.trim();
    if (!value || busy) return;
    sendMessage({ text: value });
    setInput("");
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <div className="flex min-h-[50vh] flex-col gap-6" aria-live="polite">
        {messages.length === 0 && (
          <div className="flex flex-col items-center gap-4 py-12 text-center">
            <p className="font-heading text-xl font-semibold">어디로, 언제 떠나고 싶으세요?</p>
            <p className="max-w-md text-muted-foreground">
              &ldquo;이번 주&rdquo;, &ldquo;이번 주말&rdquo;처럼 말하면 날짜를 계산해서 숲나들e의 실시간 빈방을 찾아 드립니다.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <Button key={s} variant="outline" size="sm" onClick={() => submit(s)}>
                  {s}
                </Button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message) => (
          <div key={message.id} className={cn("flex flex-col gap-3", message.role === "user" && "items-end")}>
            {message.parts.map((part, i) => {
              const key = `${message.id}-${i}`;
              switch (part.type) {
                case "text":
                  return message.role === "user" ? (
                    <p key={key} className="max-w-[85%] bg-primary px-3 py-2 text-sm whitespace-pre-wrap text-primary-foreground">
                      {part.text}
                    </p>
                  ) : (
                    <p key={key} className="text-sm leading-relaxed whitespace-pre-wrap">
                      <MessageText text={part.text.trim()} />
                    </p>
                  );
                case "tool-searchVacancy":
                  if (part.state === "output-available") {
                    const output = part.output;
                    return "error" in output ? null : <VacancyResults key={key} result={output} compact />;
                  }
                  if (part.state === "output-error") return <ToolError key={key} text="빈방 조회 중 오류가 났습니다." />;
                  return <ToolPending key={key} text="숲나들e에서 빈방을 확인하고 있습니다" />;
                case "tool-getForestStats":
                  if (part.state === "output-available") {
                    const stats = part.output;
                    return (
                      <div key={key} className="flex flex-col gap-2 border p-4">
                        <p className="font-heading text-sm font-semibold">{stats.forestName} 월별 예약률 (2025.3 – 2026.2)</p>
                        {stats.status === "ok" ? <OccupancyChart stats={stats} /> : <OccupancyUnavailable reason={stats.reason} />}
                      </div>
                    );
                  }
                  if (part.state === "output-error") return <ToolError key={key} text="예약률을 불러오지 못했습니다." />;
                  return <ToolPending key={key} text="예약률을 불러오고 있습니다" />;
                case "tool-findForest":
                  return part.state === "output-available" ? <ForestMatches key={key} matches={part.output} /> : null;
                default:
                  return null;
              }
            })}
          </div>
        ))}

        {status === "submitted" && <ToolPending text="생각하고 있습니다" />}
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{chatErrorMessage(error)}</AlertDescription>
          </Alert>
        )}
        <div ref={endRef} />
      </div>

      <form
        className="sticky bottom-4 flex items-end gap-2 border bg-background p-2 shadow-sm"
        onSubmit={(e) => {
          e.preventDefault();
          submit(input);
        }}
      >
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit(input);
            }
          }}
          rows={1}
          placeholder="예: 이번 주 강원도 4인 빈방"
          aria-label="메시지"
          className="max-h-40 min-h-9 resize-none border-0 shadow-none focus-visible:ring-0"
        />
        {busy ? (
          <Button type="button" size="icon" variant="outline" onClick={() => stop()} aria-label="중지">
            <RiStopLine />
          </Button>
        ) : (
          <Button type="submit" size="icon" disabled={!input.trim()} aria-label="보내기">
            <RiArrowUpLine />
          </Button>
        )}
      </form>
    </div>
  );
}

function chatErrorMessage(error: Error) {
  try {
    const parsed = JSON.parse(error.message);
    if (typeof parsed.error === "string") return parsed.error;
  } catch {
    // Stream errors arrive as plain text already written for users (see app/api/chat/route.ts).
    if (error.message) return error.message;
  }
  return "답변을 받지 못했습니다. 잠시 후 다시 시도해 주세요.";
}

function ToolPending({ text }: { text: string }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-center gap-2 text-muted-foreground">
        <Spinner />
        {text}…
      </p>
      <Skeleton className="h-24 w-full" />
    </div>
  );
}

function ToolError({ text }: { text: string }) {
  return (
    <Alert variant="destructive">
      <AlertDescription>{text}</AlertDescription>
    </Alert>
  );
}

function ForestMatches({ matches }: { matches: Array<{ id: string; name: string; type: string; region: string }> }) {
  const { openForest } = useForestDetail();
  if (matches.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {matches.map((m) => (
        <Button key={m.id} variant="ghost" size="sm" onClick={() => openForest(m.id)}>
          [{m.type}] {m.name}
          <span className="text-muted-foreground">{m.region}</span>
        </Button>
      ))}
    </div>
  );
}
