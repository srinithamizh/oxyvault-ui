import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { createQueryClient } from "@/data/queryClient";
import { useTheme } from "@/hooks/useTheme/useTheme";
import { apiRequest } from "@/services/apiClient/apiClient";
import { beginSession } from "@/services/sessionState/sessionState";
import ThemeProvider from "./ThemeProvider/ThemeProvider";
import AccountAppearance from "./AccountAppearance";

vi.mock("@/services/apiClient/apiClient", () => ({ apiRequest: vi.fn() }));

function Picker() {
  const theme = useTheme();
  return <button onClick={() => theme.setAccent("rose")}>{theme.mode} {theme.accent}</button>;
}

it("applies remote appearance without echoing it and saves only the edited field", async () => {
  const client = createQueryClient();
  beginSession("test");
  vi.mocked(apiRequest).mockResolvedValueOnce({ mode: "dark", accent: "blue" })
    .mockResolvedValue({ mode: "dark", accent: "rose" });
  render(<QueryClientProvider client={client}><ThemeProvider>
    <AccountAppearance userId="alice"><Picker /></AccountAppearance>
  </ThemeProvider></QueryClientProvider>);
  const button = await screen.findByText("dark blue");
  expect(apiRequest).toHaveBeenCalledTimes(1);
  fireEvent.click(button);
  await waitFor(() => expect(apiRequest).toHaveBeenCalledWith("/profile/appearance",
    { method: "PATCH", body: { accent: "rose" } }));
  expect(await screen.findByText("dark rose")).toBeVisible();
});
