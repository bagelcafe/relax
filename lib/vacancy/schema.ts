import { z } from "zod";

import { isValidDate, rangeLength } from "@/lib/dates";
import { SIDO_CODES } from "@/lib/forests/catalog";

export const MAX_RANGE_DAYS = 31;

const date = z.string().refine(isValidDate, "YYYY-MM-DD 형식의 날짜여야 합니다.");

/** Headcount used when the user does not give one: hides rooms too small for a family of four. */
export const DEFAULT_PEOPLE = 4;

export const vacancyRequestSchema = z
  .object({
    start: date,
    end: date,
    sido: z.enum(SIDO_CODES as [string, ...string[]]).optional(),
    forestIds: z.array(z.string().min(1)).max(10).optional(),
    category: z.enum(["lodging", "camping"]).optional(),
    people: z.number().int().min(1).max(20).optional(),
  })
  .refine((v) => v.end >= v.start, { message: "종료일이 시작일보다 빠릅니다.", path: ["end"] })
  .refine((v) => rangeLength({ start: v.start, end: v.end }) <= MAX_RANGE_DAYS, {
    message: `한 번에 최대 ${MAX_RANGE_DAYS}일까지 조회할 수 있습니다.`,
    path: ["end"],
  });

export type VacancyRequest = z.infer<typeof vacancyRequestSchema>;
