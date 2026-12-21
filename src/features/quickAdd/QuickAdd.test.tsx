import * as api from "@/services/apiClient/apiClient";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/renderWithProviders";
import { createTransaction } from "@/services/transactionsService/transactionsService";
import QuickAdd from "./QuickAdd";

vi.mock("@/services/transactionsService/transactionsService", () => ({ createTransaction: vi.fn() }));

it("only saves a reviewed, affordable transaction and excludes the chat message", async () => {
  const user = userEvent.setup();
  vi.mocked(createTransaction).mockImplementation(async input => ({
    ...input, id: "tx", paymentId: "cash", updatedAt: input.createdAt,
  }));
  renderWithProviders(<QuickAdd open setOpen={vi.fn()} />, {
    initialCategories: [{ id: "food", name: "Food", type: "expense" }],
  });
  await user.type(screen.getByLabelText("Message"), "Spent 15000 for lunch cash{Enter}");
  const confirm = screen.getByRole("button", { name: "Confirm & save" });
  expect(confirm).toBeDisabled();
  expect(screen.getByText(/exceeds the source balance/)).toBeVisible();
  const amount = screen.getByLabelText("Amount (₹)");
  await user.clear(amount);
  await user.type(amount, "250{Enter}");
  expect(screen.getByText(/Balance after transaction: ₹12,200.00/)).toBeVisible();
  expect(createTransaction).not.toHaveBeenCalled();
  await user.click(confirm);
  expect(await screen.findByText(/Expense saved/)).toBeVisible();
  expect(createTransaction).toHaveBeenCalledTimes(1);
  expect(vi.mocked(createTransaction).mock.calls[0][0]).toEqual({
    amount: 250, currency: "INR", sourceId: "s-3", paymentId: undefined,
    description: "Lunch", categoryId: "food", createdAt: expect.any(String),
  });
});

it("creates an income favorite without posting and lets the user enter the amount on use", async () => {
  const user = userEvent.setup();
  vi.mocked(createTransaction).mockClear();
  const template = { kind: "INCOME", description: "Tutoring", amount: null, sourceId: "s-3", categoryId: "fees" };
  const request = vi.spyOn(api, "apiRequest").mockResolvedValueOnce([]).mockResolvedValueOnce(undefined)
    .mockResolvedValue([{ ...template, id: "f1", version: 0 }]);
  try {
    renderWithProviders(<QuickAdd open setOpen={vi.fn()} />, {
      initialCategories: [{ id: "fees", name: "Fees", type: "income" }],
    });
    await user.click(screen.getByRole("tab", { name: "Favorites" }));
    await user.click(screen.getByRole("button", { name: "New favorite" }));
    await user.click(screen.getByRole("radio", { name: "Income" }));
    await user.type(screen.getByLabelText("Description"), "Tutoring");
    for (const [field, choice] of [["Category", "Fees"], ["Source", "Cash"]]) {
      await user.click(screen.getByRole("combobox", { name: field }));
      await user.click(screen.getByRole("option", { name: choice }));
    }
    await user.click(screen.getByRole("button", { name: "Save favorite" }));
    await user.click(await screen.findByRole("button", { name: /^Tutoring/ }));
    expect(request).toHaveBeenCalledWith("/favorites", expect.objectContaining({ method: "POST", body: template }));
    expect(screen.getByRole("radio", { name: "Income" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Confirm & save" })).toBeDisabled();
    await user.type(screen.getByLabelText("Amount (₹)"), "500");
    expect(screen.getByRole("button", { name: "Confirm & save" })).toBeEnabled();
    expect(createTransaction).not.toHaveBeenCalled();
  } finally {
    request.mockRestore();
  }
});
