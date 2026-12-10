import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MessageText } from "./message-text";

describe("MessageText", () => {
  it("renders **bold** and `code` without the markers", () => {
    const { container } = render(
      <p>
        <MessageText text={"이번 주말은 **12월 11일(금)–12일(토)** 숙박, 코드 `x` 끝"} />
      </p>,
    );
    expect(container.textContent).toBe("이번 주말은 12월 11일(금)–12일(토) 숙박, 코드 x 끝");
    expect(container.querySelector("strong")?.textContent).toBe("12월 11일(금)–12일(토)");
    expect(container.querySelector("code")?.textContent).toBe("x");
  });

  it("leaves unmatched markers as literal text", () => {
    const { container } = render(<MessageText text="별표 하나 * 와 **닫히지 않음" />);
    expect(container.textContent).toBe("별표 하나 * 와 **닫히지 않음");
    expect(container.querySelector("strong")).toBeNull();
  });
});
