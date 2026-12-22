import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { Insights, Overview, Upcoming, type Forecast } from "./Overview";

const summary = {
  income: 500, expense: 200, saved: 300, savingsRate: 60, previousThrough: "2026-11-22",
  previousIncome: 400, previousExpense: 250, goal: { name: "Travel", percent: 75 },
  maturity: { name: "HDFC FD", date: "2027-01-05" },
};
const forecast: Forecast = {
  weekCount: 7, weekTotal: 420, weekUnpriced: 1, overdue: 1,
  upcoming: [
    { name: "Rent", amount: 200, date: "2026-12-21", kind: "EXPENSE" },
    { name: "Chit", amount: null, date: "2026-12-22", kind: "INVESTMENT" },
  ],
};

it("compares matching dates and handles a zero income month", () => {
  const { rerender } = render(<Overview summary={summary} />);
  expect(screen.getByText("↑ 25%")).toBeVisible();
  expect(screen.getByText("↓ 20%")).toBeVisible();
  expect(screen.getByText(/Savings rate · 60%/)).toBeVisible();
  expect(screen.getByText(/1–22 Nov 2026/)).toBeVisible();
  rerender(<Overview summary={{ ...summary, income: 0, previousIncome: 0, saved: -200, savingsRate: null }} />);
  expect(screen.getByText("No income recorded")).toBeVisible();
  expect(screen.queryByText(/Infinity|NaN/)).toBeNull();
});

it("distinguishes overdue and unknown amounts and links insights to their pages", () => {
  render(<MemoryRouter>
    <Upcoming forecast={forecast} today="2026-12-22" />
    <Insights forecast={forecast} summary={summary} available={-20} />
  </MemoryRouter>);
  expect(screen.getByText(/Overdue · 21 Dec/)).toBeVisible();
  expect(screen.getByText("Amount pending")).toBeVisible();
  expect(screen.getByText(/7 payments due.*₹420 plus 1 unpriced/)).toBeVisible();
  expect(screen.getByRole("link", { name: /HDFC FD matures/ })).toHaveAttribute("href", "/investments");
  expect(screen.getByRole("link", { name: /Travel · 75%/ })).toHaveAttribute("href", "/savings-goals");
  expect(screen.getByText(/Spending is ₹50 lower/)).toBeVisible();
});
