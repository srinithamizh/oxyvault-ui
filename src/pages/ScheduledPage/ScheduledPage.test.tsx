import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/renderWithProviders";
import { apiRequest } from "@/services/apiClient/apiClient";
import { notifications, type Schedule } from "./schedules";
import ScheduleGate from "./ScheduleGate";
import ScheduleForm from "./ScheduleForm";
import ScheduledPage from "./ScheduledPage";

vi.mock("@/services/apiClient/apiClient", async original => ({
  ...await original<object>(), apiRequest: vi.fn(),
}));

it("schedules a cash expense on Mondays and Tuesdays", async () => {
  const user = userEvent.setup();
  vi.mocked(apiRequest).mockResolvedValue({});
  renderWithProviders(<ScheduleForm close={vi.fn()} />, {
    initialCategories: [{ id: "rent", name: "Rent", type: "expense" }],
  });
  async function select(name: string, option: RegExp) {
    await user.click(screen.getByRole("combobox", { name }));
    await user.click(screen.getByRole("option", { name: option }));
  }
  expect(screen.queryByText(/Time zone/i)).not.toBeInTheDocument();
  await select("Category", /^Rent$/);
  await user.type(screen.getByLabelText("Description"), "Rent");
  await user.type(screen.getByLabelText("Amount (₹)"), "500");
  await select("Account", /^Cash/);
  expect(screen.getByLabelText("Payment method")).toHaveValue("Cash");
  fireEvent.change(screen.getByLabelText("Time"), { target: { value: "10:30" } });
  await select("Repeat", /^Weekly$/);
  expect(screen.getByRole("button", { name: "Save schedule" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Mon" }));
  await user.click(screen.getByRole("button", { name: "Tue" }));
  await user.click(screen.getByRole("button", { name: "Save schedule" }));
  await waitFor(() => expect(apiRequest).toHaveBeenCalledWith("/schedules", {
    method: "POST", body: expect.objectContaining({
      name: "Rent", frequency: "WEEKLY", weekdays: 3, everyN: 1, localTime: "10:30",
      sourceId: "s-3", paymentId: undefined, categoryId: "rent", amount: "500",
    }),
  }));
});

it("keeps login usable during a slow check and blocks on the API lock event", async () => {
  let finish!: (data: { failures: Schedule[] }) => void;
  vi.mocked(notifications).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  renderWithProviders(<ScheduleGate><p>Dashboard</p></ScheduleGate>);
  expect(screen.getByText("Dashboard")).toBeVisible();
  fireEvent(window, new Event("schedule-blocked"));
  expect(screen.getByText(/Checking scheduled transactions/)).toBeVisible();
  finish({ failures: [] });
  expect(await screen.findByText("Dashboard")).toBeVisible();
});

it("blocks navigation until the server acknowledges the failed occurrence", async () => {
  const user = userEvent.setup();
  const failed: Schedule = {
    id: "schedule", runId: "run", failure: "Insufficient balance", nextRun: "2026-12-18T10:00:00Z",
    plan: { name: "Rent", action: "EXPENSE", frequency: "DAILY", everyN: 2, weekdays: 0,
      timeZone: "Asia/Kolkata", sourceId: "s-3", amount: 500 },
  };
  vi.mocked(notifications).mockResolvedValueOnce({ failures: [failed] }).mockResolvedValue({ failures: [] });
  vi.mocked(apiRequest).mockResolvedValue(undefined);
  renderWithProviders(<ScheduleGate><p>Application unlocked</p></ScheduleGate>);
  expect(await screen.findByRole("alert")).toHaveTextContent("Insufficient balance");
  await user.keyboard("{Escape}");
  expect(screen.queryByText("Application unlocked")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Skip this occurrence" }));
  expect(await screen.findByText("Application unlocked")).toBeVisible();
  expect(apiRequest).toHaveBeenCalledWith("/schedules/schedule/resolve", {
    method: "POST", body: expect.objectContaining({ runId: "run", decision: "SKIP" }),
  });
});

it("labels posted transactions as Done in history", async () => {
  vi.mocked(apiRequest).mockResolvedValue({
    active: [],
    history: [{ id: "event", name: "Rent", due: "2026-12-18T10:00:00Z", recorded: "2026-12-18T10:00:02Z", outcome: "POSTED" }],
  });
  renderWithProviders(<ScheduledPage />, { route: "/scheduled?view=history" });
  expect(await screen.findByText("Done")).toBeVisible();
});

it("identifies automatic variable contributions without assuming an amount", async () => {
  vi.mocked(apiRequest).mockResolvedValue({
    active: [{ id: "chit", nextRun: "2027-01-22T03:30:00Z", automatic: true,
      plan: { name: "Chit · Contribution 2", sourceId: "s-3", action: "CONTRIBUTION",
        frequency: "MONTHLY", everyN: 1, timeZone: "Asia/Kolkata" } }],
    history: [],
  });
  renderWithProviders(<ScheduledPage />);
  expect(await screen.findByText("Savings Scheme")).toBeVisible();
  expect(screen.queryByText("Automatic")).not.toBeInTheDocument();
  expect(screen.getByText("Enter amount when due")).toBeVisible();
});

it.each([["REPAYMENT", "EMI"], ["CONTRIBUTION", "RD"]])("labels fixed %s schedules by type", async (action, tag) => {
  vi.mocked(apiRequest).mockResolvedValue({
    active: [{ id: "fixed", nextRun: "2027-01-22T03:30:00Z", automatic: true,
      plan: { name: "Bank", sourceId: "s-3", action, amount: 500,
        frequency: "MONTHLY", everyN: 1, timeZone: "Asia/Kolkata" } }],
    history: [],
  });
  renderWithProviders(<ScheduledPage />);
  expect(await screen.findByText(tag)).toBeVisible();
});

it("prefills the next date and edits the existing schedule in place", async () => {
  const user = userEvent.setup();
  const item: Schedule = {
    id: "salary", runId: "revision", nextRun: "2099-01-18T04:30:00Z", dueDate: "2099-01-18",
    plan: { name: "Company Salary", action: "INCOME", sourceId: "s-1", paymentId: "m-1",
      categoryId: "salary", startDate: "2025-01-18", localTime: "10:00:00", timeZone: "Asia/Kolkata",
      frequency: "YEARLY", everyN: 1, weekdays: 0, amount: 150000 },
  };
  vi.mocked(apiRequest).mockResolvedValue({ active: [item], history: [] });
  renderWithProviders(<ScheduledPage />, {
    initialCategories: [{ id: "salary", name: "Salary", type: "income" }],
  });
  await user.click(await screen.findByRole("button", { name: "Edit" }));
  expect(screen.getByLabelText("Description")).toHaveValue("Company Salary");
  expect(screen.getByLabelText("Next date")).toHaveValue("2099-01-18");
  expect(screen.getByLabelText("Time")).toHaveValue("10:00");
  expect(screen.getByLabelText("Amount (₹)")).toHaveValue(150000);
  fireEvent.change(screen.getByLabelText("Amount (₹)"), { target: { value: "152000" } });
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(apiRequest).toHaveBeenCalledWith("/schedules/salary", {
    method: "PUT", body: { runId: "revision", plan: expect.objectContaining({
      amount: "152000", frequency: "YEARLY", sourceId: "s-1", paymentId: "m-1",
      startDate: "2099-01-18", timeZone: "Asia/Kolkata", categoryId: "salary",
    }) },
  }));
});
