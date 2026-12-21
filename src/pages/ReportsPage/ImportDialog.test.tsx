import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/renderWithProviders";
import { apiRequest } from "@/services/apiClient/apiClient";
import ImportDialog from "./ImportDialog";

vi.mock("@/services/apiClient/apiClient", async original => ({
  ...await original<object>(),
  apiRequest: vi.fn(),
}));

it("lets the user map an unknown category and confirm the original CSV", async () => {
  const user = userEvent.setup();
  const saved = vi.fn();
  renderWithProviders(<ImportDialog close={vi.fn()} saved={saved} />, {
    initialCategories: [
      { id: "salary", name: "Salary", type: "income" },
      { id: "food", name: "Groceries", type: "expense" },
    ],
  });
  const file = new File([[
    "Date,Type,Description,Amount,Source,Category,Payment",
    "2025-01-01,Income,Salary,25000.00,Cash,Salary,Cash",
    "2025-01-02,Expense,Groceries,800.50,Cash,Food,Cash",
  ].join("\r\n")], "transactions.csv", { type: "text/csv" });
  await user.upload(screen.getByLabelText("Transaction file"), file);
  const select = await screen.findByRole("combobox", { name: /expense category “Food” was not found/ });
  expect(within(select).queryByRole("option", { name: "Salary" })).toBeNull();
  expect(screen.getByRole("button", { name: "Import" })).toBeDisabled();
  await user.selectOptions(select, "food");
  expect(screen.getByRole("list")).toHaveTextContent("Groceries");
  expect(apiRequest).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Import 2 transactions" }));
  expect(apiRequest).toHaveBeenCalledWith("/transactions/import", expect.objectContaining({
    body: { rows: [expect.objectContaining({ categoryId: "salary" }), expect.objectContaining({ categoryId: "food" })] },
  }));
  expect(saved).toHaveBeenCalledWith(2);
});
