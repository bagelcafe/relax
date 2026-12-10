import type { Metadata } from "next";
import { Geist_Mono, Nunito_Sans, Raleway } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";

const nunitoSansHeading = Nunito_Sans({ subsets: ["latin"], variable: "--font-heading" });

const raleway = Raleway({ subsets: ["latin"], variable: "--font-sans" });

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "숲나들e 자연휴양림 이번달 빈방 찾기",
  description: "이번 달 전국 자연휴양림 빈방을 채팅이나 필터로 찾고, 지난 1년 월별 예약률을 확인하세요. 이번 달만 조회할 수 있습니다.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      className={cn("h-full", "antialiased", geistMono.variable, "font-sans", raleway.variable, nunitoSansHeading.variable)}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
