import { kakaoJavascriptKey } from "@/lib/env";
import { getForestInfo } from "@/lib/forests/info";

/** Address, phone, photo and coordinates of one forest, plus the browser key for the Kakao map. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const info = getForestInfo(id);
  if (!info) return Response.json({ error: "알 수 없는 휴양림입니다." }, { status: 404 });
  return Response.json({ info, kakaoMapKey: kakaoJavascriptKey() });
}
