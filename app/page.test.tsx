import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import Home from "@/app/page";

vi.mock("@/components/chat/chat-panel", () => ({ ChatPanel: () => <div>chat</div> }));

test("홈 화면은 서비스 이름과 두 가지 찾기 방식을 보여 준다", () => {
  render(<Home />);

  expect(screen.getByRole("heading", { level: 1, name: "숲빈방" })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: /채팅으로 찾기/ })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: /직접 찾기/ })).toBeInTheDocument();
});
