import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "@/App";
import { renderWithProviders } from "@/test/renderWithProviders";
import { apiRequest } from "@/services/apiClient/apiClient";
import AuditLogsPage from "./AuditLogsPage";

vi.mock("@/services/apiClient/apiClient", async original => ({
  ...await original<object>(), apiRequest: vi.fn(),
}));

const entry = {
  id: "event", area: "FINANCE", occurredAt: "2026-12-21T00:00:00Z", actor: "You",
  action: "Updated transaction", detail: "INR 25 → INR 50", targetId: "transaction-id",
};

it("opens from Settings, pages through activity and resets the page when filtering", async () => {
  const user = userEvent.setup();
  vi.mocked(apiRequest).mockResolvedValueOnce({ content: [entry], page: { totalPages: 2 } })
    .mockResolvedValueOnce({ content: [{ ...entry, action: "Created transaction" }], page: { totalPages: 2 } })
    .mockResolvedValue({ content: [], page: { totalPages: 0 } });
  renderWithProviders(<App />, { route: "/settings/appearance" });
  const nav = screen.getByRole("navigation", { name: "Settings sections" });
  await user.click(within(nav).getByRole("link", { name: "Audit Logs" }));
  expect(await screen.findByText(entry.detail)).toBeVisible();
  expect(screen.getByText("Updated transaction")).toBeVisible();
  expect(screen.getByRole("time")).toHaveAttribute("datetime", entry.occurredAt);
  await user.click(screen.getByText("Record ID"));
  expect(screen.getByText(entry.targetId)).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Next page" }));
  expect(await screen.findByText("Created transaction")).toBeVisible();
  expect(apiRequest).toHaveBeenLastCalledWith("/audit-logs", expect.objectContaining({ query: { page: "1", size: "20" } }));
  await user.click(screen.getByRole("button", { name: "Security" }));
  expect(await screen.findByText("No activity recorded for this filter.")).toBeVisible();
  expect(apiRequest).toHaveBeenLastCalledWith("/audit-logs", expect.objectContaining({
    query: { page: "0", size: "20", area: "SECURITY" },
  }));
});

it("recovers from a failed request", async () => {
  vi.mocked(apiRequest).mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ content: [entry], page: { totalPages: 1 } });
  renderWithProviders(<AuditLogsPage />);
  await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
  expect(await screen.findByText(entry.detail)).toBeVisible();
});
