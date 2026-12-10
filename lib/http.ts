/**
 * Reads a JSON API response. Hosting platforms answer timeouts and crashes with
 * plain-text or HTML pages (e.g. Vercel's 504 FUNCTION_INVOCATION_TIMEOUT), so a
 * body that is not JSON becomes a readable Korean error instead of a parse error.
 */
export async function readJson<T>(response: Response): Promise<T> {
  const text = await response.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(
      response.status === 504 || /TIMEOUT/i.test(text)
        ? "숲나들e 응답이 늦어 시간 안에 조회를 마치지 못했습니다. 잠시 후 다시 찾거나 휴양림을 하나만 골라 찾아 주세요."
        : `조회에 실패했습니다. 잠시 후 다시 시도해 주세요. (HTTP ${response.status})`,
    );
  }
  if (!response.ok) {
    const message = typeof body === "object" && body && "error" in body ? String((body as { error: unknown }).error) : null;
    throw new Error(message ?? `조회에 실패했습니다. (HTTP ${response.status})`);
  }
  return body as T;
}
