import type * as DashboardModule from "./dashboard";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/renderWithProviders";
import DashboardPage from "./DashboardPage";
import { currentWeek, getDashboard } from "./dashboard";

vi.mock("./dashboard", async importOriginal => ({
  ...await importOriginal<typeof DashboardModule>(),
  getDashboard: vi.fn(),
}));

const days = [
  { date: "2026-12-01", income: 5000, expense: 150 },
  { date: "2026-12-02", income: 0, expense: 50 },
];

it("keeps prior-month Monday and future weekdays out of the chart", () => {
  expect(currentWeek(days)).toEqual([undefined, ...days, undefined, undefined, undefined, undefined]);
});

it("shows daily totals, category spending, current accounts and recent activity", async () => {
  vi.mocked(getDashboard).mockResolvedValueOnce({
    days,
    categories: [{ id: "food", name: "Food", amount: 200 }],
    recent: [{ id: "lunch", createdAt: "2026-12-02T10:00:00Z", amount: 50,
      description: "Lunch", category: "Food", source: "Cash", type: "EXPENSE" }],
  });
  const user = userEvent.setup();
  renderWithProviders(<DashboardPage />);
  expect(await screen.findByText("Lunch")).toBeVisible();
  expect(screen.getByRole("button", { name: /2026-12-01, income ₹5,000, expense ₹150/ })).toBeVisible();
  expect(screen.getByText("Food")).toBeVisible();
  expect(screen.getByText("Cash on hand")).toBeVisible();
  expect(screen.getByText("Outstanding balance")).toBeVisible();
  expect(screen.queryByText("Home Loan")).not.toBeInTheDocument();
  expect(screen.getByText("−₹50")).toBeVisible();
  expect(screen.getByText("₹2,48,820")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Hide balances" }));
  expect(screen.queryByText("₹2,48,820")).not.toBeInTheDocument();
});

it("offers retry and shows empty states after recovery", async () => {
  vi.mocked(getDashboard).mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ days: [{ ...days[0], income: 0, expense: 0 }], categories: [], recent: [] });
  const user = userEvent.setup();
  renderWithProviders(<DashboardPage />);
  await user.click(await screen.findByRole("button", { name: "Retry" }));
  expect(await screen.findByText("No transactions this month")).toBeVisible();
  expect(screen.getByText("No expenses this month")).toBeVisible();
});

it("tracks the selected day and dismisses the trend tooltip on exit or Escape", async () => {
  vi.mocked(getDashboard).mockResolvedValueOnce({ days, categories: [], recent: [] });
  const user = userEvent.setup();
  renderWithProviders(<DashboardPage />);
  const first = await screen.findByRole("button", { name: /2026-12-01/ });
  const second = screen.getByRole("button", { name: /2026-12-02/ });
  await user.hover(first);
  expect(screen.getByRole("tooltip")).toHaveTextContent("₹5,000");
  await user.hover(second);
  expect(screen.getByRole("tooltip")).toHaveTextContent("₹50");
  expect(screen.getByRole("tooltip")).not.toHaveTextContent("₹5,000");
  await user.unhover(second);
  expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  await user.click(first);
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
});
