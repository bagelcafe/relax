import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import { OCCUPANCY_MONTHS } from "@/lib/occupancy/compute";

import { OccupancyChart } from "./occupancy-chart";

const months = OCCUPANCY_MONTHS.map((yearMonth, i) => ({
  forestId: "0111",
  yearMonth,
  rate: i === 4 ? 0.92 : 0.4,
  weekendRate: 0.8,
  bookedNights: 400 + i,
  roomCount: 36,
  cancelledCount: 0,
}));

const stats = {
  status: "ok" as const,
  forestId: "0111",
  months,
  average: months.reduce((s, m) => s + m.rate, 0) / months.length,
  peak: months[4],
};

test("월별 예약률 차트는 평균, 최고 달, 막대별 값을 보여 준다", () => {
  render(<OccupancyChart stats={stats} />);

  expect(screen.getByText("12개월 평균").nextSibling).toHaveTextContent("44%");
  expect(screen.getByText("가장 붐빈 달").nextSibling).toHaveTextContent("7월");
  expect(screen.getAllByRole("button", { name: /예약률 \d+%/ })).toHaveLength(12);

  fireEvent.mouseEnter(screen.getByRole("button", { name: "2025년 7월 예약률 92%" }));
  expect(screen.getByText(/예약 404박 \/ 객실 36개/)).toBeInTheDocument();
});

test("표로 보기를 누르면 같은 값을 표로 보여 준다", () => {
  render(<OccupancyChart stats={stats} />);
  fireEvent.click(screen.getByRole("button", { name: "표로 보기" }));
  expect(screen.getByRole("table")).not.toHaveClass("sr-only");
  expect(screen.getAllByRole("row")).toHaveLength(13);
});
