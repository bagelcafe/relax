import { tool, type InferUITools, type UIMessage } from "ai";
import { z } from "zod";

import { addDays, isValidDate, rangeLength, thisMonthWindow, todayInSeoul } from "@/lib/dates";
import { FOREST_TYPE_LABEL, SIDO, resolveSido, searchForests, getForest } from "@/lib/forests/catalog";
import { getForestStats } from "@/lib/occupancy/repository";
import { findVacancy } from "@/lib/vacancy";
import { DEFAULT_PEOPLE, MAX_RANGE_DAYS } from "@/lib/vacancy/schema";

/** Headcount for a chat search: the user's number, none when they said it does not matter, else the default. */
export function resolvePeople(people: number | undefined, anyPeople: boolean | undefined): number | undefined {
  if (anyPeople) return undefined;
  return people ?? DEFAULT_PEOPLE;
}

/** foresttrip time per chat search; the rest of the route's 60 s goes to the model. */
const CHAT_SEARCH_BUDGET_MS = 30_000;

export const chatTools = {
  findForest: tool({
    description:
      "Find recreation forests (자연휴양림) by name or city. Use before searchVacancy or getForestStats when the user names a specific forest.",
    inputSchema: z.object({ query: z.string().describe("Forest name or city, e.g. '대관령', '가평'") }),
    execute: async ({ query }) =>
      searchForests(query, 8).map((f) => ({
        id: f.id,
        name: f.name,
        type: FOREST_TYPE_LABEL[f.type],
        region: `${SIDO[f.sido]} ${f.city}`,
      })),
  }),

  searchVacancy: tool({
    description:
      "Check real-time availability on foresttrip.go.kr for stay dates in this month only (later dates are cut at month end). Call only when the user asks for vacancies. Provide either region or forestIds. Dates are stay nights (check-in dates).",
    inputSchema: z.object({
      startDate: z.string().describe("First stay night, YYYY-MM-DD"),
      endDate: z.string().describe("Last stay night, YYYY-MM-DD"),
      region: z.string().optional().describe("Korean region words like '강원', '경기', '제주'"),
      forestIds: z.array(z.string()).max(10).optional().describe("Forest ids from findForest"),
      category: z.enum(["lodging", "camping"]).optional().describe("lodging = 숙소 (default), camping = 야영장"),
      people: z
        .number()
        .int()
        .min(1)
        .max(20)
        .optional()
        .describe(`Headcount. Omit when the user did not say; ${DEFAULT_PEOPLE} people is then used.`),
      anyPeople: z.boolean().optional().describe("true only when the user says headcount does not matter (인원 상관없이)"),
    }),
    execute: async ({ startDate, endDate, region, forestIds, category, people, anyPeople }) => {
      const today = todayInSeoul();
      if (!isValidDate(startDate) || !isValidDate(endDate) || endDate < startDate) {
        return { error: "날짜 형식이 올바르지 않습니다. YYYY-MM-DD로 다시 요청하세요." };
      }
      const start = startDate < today ? today : startDate;
      const end = rangeLength({ start, end: endDate }) > MAX_RANGE_DAYS ? addDays(start, MAX_RANGE_DAYS - 1) : endDate;
      const sido = region ? resolveSido(region) : undefined;
      if (!forestIds?.length && !sido) {
        return { error: "지역이나 휴양림을 알 수 없습니다. 사용자에게 지역을 물어보세요." };
      }
      // The chat route also needs time for the model's answer within its 60 s limit.
      return findVacancy(
        { range: { start, end }, sido, forestIds, category, people: resolvePeople(people, anyPeople) },
        { budgetMs: CHAT_SEARCH_BUDGET_MS },
      );
    },
  }),

  getForestStats: tool({
    description:
      "Monthly average occupancy for 2025-03 to 2026-02 (national forests only), from 산림청 open data. Use when the user asks how busy or popular a forest is.",
    inputSchema: z.object({ forestId: z.string() }),
    execute: async ({ forestId }) => {
      const stats = await getForestStats(forestId);
      return { ...stats, forestName: getForest(forestId)?.name ?? forestId };
    },
  }),
};

export type ChatTools = InferUITools<typeof chatTools>;
export type ChatMessage = UIMessage<never, never, ChatTools>;

export function chatInstructions(now = new Date()) {
  const today = todayInSeoul(now);
  const window = thisMonthWindow(today);
  return `You are the assistant of "숲나들e 자연휴양림 이번달 빈방 찾기", a concise Korean service that checks this month's vacancies at Korean recreation forests (자연휴양림).

Today is ${today} (Asia/Seoul). Always answer in Korean.

Date rules:
- Dates are stay nights (check-in dates). "이번 주" = today through this Sunday. "이번 주말" = this Friday and Saturday nights. "다음 주" = next Monday through next Sunday. "다음 주말" = next week's Friday and Saturday nights.
- This service checks only this month: ${window.start} through ${window.end}. Clip any requested range to that window and say the result covers only up to ${window.end}. If the whole request is outside it (e.g. next month), do not call searchVacancy; say only this month can be checked and suggest the official site https://www.foresttrip.go.kr/main.do?hmpgId=FRIP.
- Before calling searchVacancy, resolve relative dates yourself, and state the resolved dates in your answer.
- Headcount: if the user gives no headcount, omit "people"; the search then uses ${DEFAULT_PEOPLE} people. Say in your answer that you looked for rooms for ${DEFAULT_PEOPLE} or more and that they can tell you a different number or "인원 상관없이".

Behaviour:
- Only call searchVacancy when the user asks about vacancies. If region and forest are both missing, ask which region.
- If the user names a forest, call findForest first, then use its id.
- Never invent availability. Summarize only what tool results contain. The UI already renders result cards, so keep the text short: how many forests have rooms, the best options, and any forests that could not be checked. Results list national (국립) forests first; mention them first too. When a room has "prices" (KRW per night by date), you may quote the nightly price, e.g. "1박 58,000원".
- If results report failures such as "netfunnel_required", "login_failed" or "not_configured", explain briefly in plain Korean that live data could not be fetched and suggest checking foresttrip directly. Never show these internal codes, tool names or variable names to the user; the result card already shows the reason and a link.

Formatting:
- Write short plain-text paragraphs. You may use **bold** for the key fact. No headings, tables, links, code formatting or bullet nesting.
- Write date ranges with "–" (e.g. 12월 11일(금)–12일(토)), never "~".
- Occupancy statistics exist only for national (국립) forests; public and private forests have no historical data.
- Booking happens on foresttrip.go.kr; this service never books on the user's behalf.`;
}
