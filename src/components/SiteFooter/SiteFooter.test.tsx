import { screen, within } from "@testing-library/react";
import App from "@/App";
import { PORTFOLIO_URL } from "@/app/links";
import { renderWithProviders } from "@/test/renderWithProviders";

describe("SiteFooter", () => {
  it.each([
    ["/login", null],
    ["/register", null],
    ["/dashboard", undefined],
    ["/reports", undefined],
    ["/scheduled", undefined],
    ["/credits-debits/credits", undefined],
    ["/investments", undefined],
    ["/settings/appearance", undefined],
    ["/settings/sources", undefined],
  ])("shows the copyright and a portfolio link on %s", (route, user) => {
    renderWithProviders(<App />, { route, user });
    const footer = screen.getByRole("contentinfo");
    expect(footer).toHaveTextContent(`© ${new Date().getFullYear()} OxyVault. All rights reserved.`);
    expect(footer).toHaveTextContent("Developed by Thamizharasan Srinivasan");
    const link = within(footer).getByRole("link", { name: "Thamizharasan Srinivasan" });
    expect(link).toHaveAttribute("href", PORTFOLIO_URL);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });

  it("keeps the desktop credit in the sidebar and the mobile footer outside the page content", () => {
    renderWithProviders(<App />, { route: "/dashboard" });
    expect(screen.getByRole("contentinfo")).toHaveClass("hidden", "max-[800px]:block");
    expect(within(screen.getByRole("complementary")).getByText(/All rights reserved/)).toBeInTheDocument();
    expect(screen.queryByText(/Verify reports against bank statements/)).not.toBeInTheDocument();
  });
});
