import type { SidoCode } from "@/lib/forests/catalog";
import { findVacancy } from "@/lib/vacancy";
import { vacancyRequestSchema } from "@/lib/vacancy/schema";

// Answers come within ~45 s (the search time budget); the rest of the time lets
// after() finish refreshing slow forests so the next search is answered from the cache.
export const maxDuration = 300;

/** Manual filter search. foresttrip is only queried when this endpoint is called. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = vacancyRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "잘못된 요청입니다." }, { status: 400 });
  }
  const { start, end, sido, forestIds, category, people } = parsed.data;
  const result = await findVacancy({
    range: { start, end },
    sido: sido as SidoCode | undefined,
    forestIds,
    category,
    people,
  });
  return Response.json(result);
}
