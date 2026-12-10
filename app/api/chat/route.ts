import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  toUIMessageStream,
} from "ai";

import { getChatModel, readAzureConfig } from "@/lib/ai/model";
import { chatInstructions, chatTools, type ChatMessage } from "@/lib/chat/tools";

// Answers come within ~45 s (the search time budget); the rest of the time lets
// after() finish refreshing slow forests so the next search is answered from the cache.
export const maxDuration = 300;

export async function POST(request: Request) {
  const model = getChatModel();
  if (!model) {
    const config = readAzureConfig();
    const missing = config.ok ? [] : config.missing;
    return Response.json(
      {
        error: `채팅을 쓰려면 Azure OpenAI 설정이 필요합니다 (없음: ${missing.join(", ")}). 직접 찾기 탭은 지금도 쓸 수 있습니다.`,
      },
      { status: 503 },
    );
  }

  const { messages }: { messages: ChatMessage[] } = await request.json();

  const result = streamText({
    model,
    instructions: chatInstructions(),
    messages: await convertToModelMessages(messages.slice(-20)),
    tools: chatTools,
    stopWhen: isStepCount(5),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream, onError: chatErrorText }),
  });
}

/** Turn provider errors into messages a user (or the operator) can act on, without leaking secrets. */
function chatErrorText(error: unknown): string {
  const status = (error as { statusCode?: number })?.statusCode;
  const text = error instanceof Error ? error.message : String(error);
  // The URL never contains the key (Azure sends it in the api-key header), so it is safe to log.
  console.error("[chat]", status ?? "", text, (error as { url?: string })?.url ?? "");
  if (status === 401 || status === 403) return "Azure OpenAI 인증에 실패했습니다. API 키와 엔드포인트를 확인해 주세요.";
  if (status === 404) return "Azure OpenAI 배포(deployment)를 찾지 못했습니다. 배포 이름과 API 버전을 확인해 주세요.";
  if (status === 429) return "Azure OpenAI 사용량 한도에 걸렸습니다. 잠시 후 다시 시도해 주세요.";
  if (/content.?filter|content_filter/i.test(text)) return "Azure 콘텐츠 필터에 걸려 답변하지 못했습니다. 질문을 바꿔 다시 시도해 주세요.";
  return "답변을 만드는 중 오류가 났습니다. 잠시 후 다시 시도해 주세요.";
}
