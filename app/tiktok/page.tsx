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
  const isEn = query.lang === "en";
  const error = typeof query.error === "string" ? query.error : null;
  const credentials = tiktokCredentials();
  const session = credentials ? await openSession((await cookies()).get(SESSION_COOKIE)?.value, credentials.clientSecret) : null;

  const copy = isEn
    ? {
        title: "Connect TikTok Account",
        description: "Connect your TikTok account so this service can publish content to it. You can disconnect at any time.",
        errorTitle: "Could not connect",
        connectedLabel: "Connected TikTok account",
        defaultAccount: "TikTok account",
        connectedStatus: "Connected · Scope: ",
        disconnect: "Disconnect",
        login: "Continue with TikTok",
        backHome: "← Back to Homepage",
        terms: "Terms of Service",
        privacy: "Privacy Policy",
      }
    : {
        title: "TikTok 계정 연결",
        description: "TikTok 계정을 연결하면 이 서비스가 내 계정에 콘텐츠를 올릴 수 있습니다. 연결은 언제든 해제할 수 있습니다.",
        errorTitle: "연결하지 못했습니다",
        connectedLabel: "연결된 TikTok 계정",
        defaultAccount: "TikTok 계정",
        connectedStatus: "연결됨 · 권한: ",
        disconnect: "연결 해제",
        login: "TikTok으로 로그인",
        backHome: "← 홈으로 돌아가기",
        terms: "이용약관",
        privacy: "개인정보처리방침",
      };

  const homeHref = isEn ? "/?lang=en" : "/";

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-10">
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-4">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">{copy.title}</h1>
          <nav aria-label="Language" className="flex shrink-0 items-center gap-2 text-xs">
            <a
              href="/tiktok"
              className={!isEn ? "font-semibold text-foreground underline underline-offset-4" : "text-muted-foreground hover:text-foreground"}
            >
              한국어
            </a>
            <span aria-hidden className="text-muted-foreground">
              |
            </span>
            <a
              href="/tiktok?lang=en"
              className={isEn ? "font-semibold text-foreground underline underline-offset-4" : "text-muted-foreground hover:text-foreground"}
            >
              English
            </a>
          </nav>
        </div>
        <p className="text-sm text-muted-foreground">{copy.description}</p>
      </header>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>{copy.errorTitle}</AlertTitle>
          <AlertDescription>{errorMessage(error)}</AlertDescription>
        </Alert>
      )}

      {session ? (
        <section className="flex flex-col gap-4 border p-4" aria-label={copy.connectedLabel}>
          <div className="flex items-center gap-3">
            {session.avatarUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- TikTok CDN avatar, not worth configuring remotePatterns for
              <img src={session.avatarUrl} alt="" width={48} height={48} className="size-12 rounded-full" />
            )}
            <div className="flex flex-col">
              <span className="font-medium">{session.displayName ?? copy.defaultAccount}</span>
              <span className="text-xs text-muted-foreground">
                {copy.connectedStatus}
                {session.scope}
              </span>
            </div>
          </div>
          <form action="/auth/tiktok/logout" method="post">
            <Button type="submit" variant="outline">
              {copy.disconnect}
            </Button>
          </form>
        </section>
      ) : (
        // A plain link (not next/link) so the login route is never prefetched.
        <a href="/auth/tiktok/login" className={buttonVariants({ size: "lg", className: "self-start px-4" })}>
          {copy.login}
        </a>
      )}

      <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <a href={homeHref} className="underline underline-offset-4 hover:text-foreground">
          {copy.backHome}
        </a>
        <span aria-hidden>·</span>
        <a href="/terms.html" className="underline underline-offset-4 hover:text-foreground">
          {copy.terms}
        </a>
        <span aria-hidden>·</span>
        <a href="/privacy.html" className="underline underline-offset-4 hover:text-foreground">
          {copy.privacy}
        </a>
      </p>
    </main>
  );
}
