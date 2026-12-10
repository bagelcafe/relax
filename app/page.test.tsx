import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import Home from "@/app/page";

vi.mock("@/components/chat/chat-panel", () => ({ ChatPanel: () => <div>chat</div> }));

test("홈 화면은 서비스 이름과 두 가지 찾기 방식을 보여 준다", () => {
  render(<Home />);

  expect(screen.getByRole("heading", { level: 1, name: "숲나들e 자연휴양림 이번달 빈방 찾기" })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: /채팅으로 찾기/ })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: /직접 찾기/ })).toBeInTheDocument();
});

test("제목 아래에 제약 사항과 공식 사이트 주소를 보여 준다", () => {
  render(<Home />);

  const notices = screen.getByRole("list", { name: "이용 안내" });
  expect(notices).toHaveTextContent("제약 사항: 이번 달만 조회할 수 있습니다");
  const link = screen.getByRole("link", { name: /^공식 사이트 https:\/\/www\.foresttrip\.go\.kr\/main\.do\?hmpgId=FRIP/ });
  expect(link).toHaveAttribute("href", "https://www.foresttrip.go.kr/main.do?hmpgId=FRIP");
  expect(link).toHaveAttribute("target", "_blank");
});
