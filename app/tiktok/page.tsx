import type { Metadata } from "next";
import { cookies } from "next/headers";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { tiktokCredentials } from "@/lib/env";
import { openSession, SESSION_COOKIE } from "@/lib/tiktok/session";

export const metadata: Metadata = { title: "TikTok 계정 연결" };

const ERROR_MESSAGES: Record<string, string> = {
  access_denied: "TikTok에서 권한 허용을 취소했습니다.",
  invalid_state: "로그인 요청이 만료됐거나 올바르지 않습니다. 다시 시도해 주세요.",
  missing_code: "TikTok이 인증 코드를 보내지 않았습니다. 다시 시도해 주세요.",
  not_configured: "서버에 TikTok 앱 키가 설정되지 않았습니다.",
};

function errorMessage(code: string) {
  return ERROR_MESSAGES[code] ?? `TikTok 로그인에 실패했습니다. (${code})`;
}

export default async function TikTokPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const error = typeof query.error === "string" ? query.error : null;
  const credentials = tiktokCredentials();
  const session = credentials ? await openSession((await cookies()).get(SESSION_COOKIE)?.value, credentials.clientSecret) : null;

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-10">
      <header className="flex flex-col gap-2">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">TikTok 계정 연결</h1>
        <p className="text-sm text-muted-foreground">TikTok 계정을 연결하면 이 서비스가 내 계정에 콘텐츠를 올릴 수 있습니다. 연결은 언제든 해제할 수 있습니다.</p>
      </header>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>연결하지 못했습니다</AlertTitle>
          <AlertDescription>{errorMessage(error)}</AlertDescription>
        </Alert>
      )}

      {session ? (
        <section className="flex flex-col gap-4 border p-4" aria-label="연결된 TikTok 계정">
          <div className="flex items-center gap-3">
            {session.avatarUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- TikTok CDN avatar, not worth configuring remotePatterns for
              <img src={session.avatarUrl} alt="" width={48} height={48} className="size-12 rounded-full" />
            )}
            <div className="flex flex-col">
              <span className="font-medium">{session.displayName ?? "TikTok 계정"}</span>
              <span className="text-xs text-muted-foreground">연결됨 · 권한: {session.scope}</span>
            </div>
          </div>
          <form action="/auth/tiktok/logout" method="post">
            <Button type="submit" variant="outline">
              연결 해제
            </Button>
          </form>
        </section>
      ) : (
        // A plain link (not next/link) so the login route is never prefetched.
        <a href="/auth/tiktok/login" className={buttonVariants({ size: "lg", className: "self-start px-4" })}>
          TikTok으로 로그인
        </a>
      )}

      <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <a href="/" className="underline underline-offset-4 hover:text-foreground">
          &larr; 홈으로 돌아가기
        </a>
        <span aria-hidden>·</span>
        <a href="/terms.html" className="underline underline-offset-4 hover:text-foreground">
          이용약관
        </a>
        <span aria-hidden>·</span>
        <a href="/privacy.html" className="underline underline-offset-4 hover:text-foreground">
          개인정보처리방침
        </a>
      </p>
    </main>
  );
}
