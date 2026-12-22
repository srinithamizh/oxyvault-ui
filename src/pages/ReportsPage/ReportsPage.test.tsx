import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ReportsPage from "./ReportsPage";
import { renderWithProviders } from "@/test/renderWithProviders";
import {
  createTransaction,
  deleteTransaction,
  getTransactions,
  updateTransaction,
} from "@/services/transactionsService/transactionsService";
import type { TransactionPage } from "@/services/transactionsService/transactionsService";
import type { TransactionCategory } from "@/types/transactionOptions";
import {
  createSource,
  getSources,
} from "@/services/sourcesService/sourcesService";
import {
  createPaymentMethod,
  getPaymentMethods,
} from "@/services/paymentMethodsService/paymentMethodsService";
import {
  createCategory,
  getCategories,
} from "@/services/transactionCategoriesService/transactionCategoriesService";
import { beginSession } from "@/services/sessionState/sessionState";
import { testSources } from "@/test/fixtures/sources";
import { testPaymentMethods } from "@/test/fixtures/paymentMethods";

vi.mock("@/services/transactionsService/transactionsService", () => ({
  createTransaction: vi.fn(),
  deleteTransaction: vi.fn(),
  getTransactions: vi.fn(),
  updateTransaction: vi.fn(),
}));

vi.mock("@/services/sourcesService/sourcesService", () => ({
  createSource: vi.fn(),
  deleteSource: vi.fn(),
  getSources: vi.fn(),
  updateSource: vi.fn(),
}));

vi.mock("@/services/paymentMethodsService/paymentMethodsService", () => ({
  createPaymentMethod: vi.fn(),
  deletePaymentMethod: vi.fn(),
  getPaymentMethods: vi.fn(),
  updatePaymentMethod: vi.fn(),
}));

vi.mock("@/services/transactionCategoriesService/transactionCategoriesService", () => ({
  createCategory: vi.fn(),
  deleteCategory: vi.fn(),
  getCategories: vi.fn(),
  updateCategory: vi.fn(),
}));

const categories: TransactionCategory[] = [
  { id: "category-expense", name: "Food", type: "expense" },
  { id: "category-income", name: "Salary", type: "income" },
];

const row = {
  id: "txn-1",
  description: "Lunch",
  amount: 250.5,
  sourceId: "s-1",
  paymentId: "m-1",
  categoryId: "category-expense",
  currency: "INR",
  additionalInfo: "Cafe",
  createdAt: "2026-10-21T10:15:30Z",
  updatedAt: "2026-10-21T10:15:30Z",
};

function page(number = 0): TransactionPage {
  return {
    firstTransactionAt: "2026-10-01T10:00:00Z",
    lastTransactionAt: "2026-10-21T10:00:00Z",
    totalIncome: 875, totalExpense: 620.75,
    content: [row],
    page: { size: 25, number, totalElements: 26, totalPages: 2 },
  };
}

function renderReports() {
  return renderWithProviders(<ReportsPage />, {
    route: "/reports",
    initialCategories: categories,
  });
}

describe("ReportsPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    beginSession("test-token");
    vi.mocked(getTransactions).mockResolvedValue(page());
    vi.mocked(createTransaction).mockResolvedValue(row);
    vi.mocked(updateTransaction).mockResolvedValue({ ...row, description: "Updated lunch" });
    vi.mocked(deleteTransaction).mockResolvedValue(undefined);
    vi.mocked(getSources).mockResolvedValue(testSources);
    vi.mocked(createSource).mockResolvedValue(testSources[2]);
    vi.mocked(getPaymentMethods).mockResolvedValue(testPaymentMethods);
    vi.mocked(createPaymentMethod).mockResolvedValue(testPaymentMethods[0]);
    vi.mocked(getCategories).mockResolvedValue(categories);
    vi.mocked(createCategory).mockResolvedValue(categories[0]);
  });

  it("combines filters, validates dates and resets pagination", async () => {
    const user = userEvent.setup();
    vi.mocked(getTransactions).mockImplementation(async ({ page: number }) => page(number));
    renderReports();
    await user.click(await screen.findByRole("button", { name: "Next" }));
    await user.click(screen.getByRole("button", { name: "Filters" }));
    await user.click(screen.getByRole("radio", { name: "Expense" }));
    for (const [name, option] of [["Category", "Food"], ["Source", "HDFC Bank"], ["Payment method", "UPI"]]) {
      await user.click(screen.getByRole("combobox", { name }));
      expect(screen.getAllByRole("option", { name: "All" })).toHaveLength(1);
      await user.click(screen.getByRole("option", { name: option }));
    }
    fireEvent.change(screen.getByLabelText("From date"), { target: { value: "2026-12-18" } });
    fireEvent.change(screen.getByLabelText("To date"), { target: { value: "2026-12-17" } });
    const apply = screen.getByRole("button", { name: "Apply filters" });
    expect(apply).toBeDisabled();
    fireEvent.change(screen.getByLabelText("To date"), { target: { value: "2026-12-18" } });
    await user.click(apply);
    expect(within(screen.getByText("Report period")).getByText("18 Dec 2026")).toBeVisible();
    expect(getTransactions).toHaveBeenLastCalledWith({
      page: 0, size: 25, sourceId: "s-1", categoryId: "category-expense", paymentId: "m-1", type: "EXPENSE",
      from: new Date(2026, 11, 18).toISOString(),
      to: new Date(2026, 11, 18, 23, 59, 59, 999).toISOString().replace(".999Z", ".999999Z"),
    });
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    expect(screen.getByRole("radio", { name: "All" })).toBeChecked();
    expect(screen.getByLabelText("To date")).toHaveValue("");
    expect(await screen.findByText("All dates · 1 Oct 2026 – 21 Oct 2026")).toBeVisible();
  });

  it.each([
    ["TRANSFER_OUT", "report-expense"],
    ["TRANSFER_IN", "report-income"],
  ] as const)("styles %s amounts and arrows by direction", async (direction, color) => {
    vi.mocked(getTransactions).mockResolvedValue({ ...page(), content: [{
      ...row, description: "Account transfer", categoryId: "", paymentId: "",
      transfer: { id: "transfer-1", direction, account: "Cash" },
    }] });
    renderReports();
    const entry = await screen.findByRole("region", { name: "Account transfer" });
    expect(within(entry).getByRole("strong")).toHaveClass(color);
  });

  it("returns to the last available page when another device removes the final row", async () => {
    const user = userEvent.setup();
    vi.mocked(getTransactions).mockResolvedValueOnce(page()).mockResolvedValueOnce({
      ...page(1), content: [], page: { number: 1, size: 25, totalElements: 25, totalPages: 1 },
    });
    renderReports();
    await screen.findByText("Lunch");
    await user.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(getTransactions).toHaveBeenLastCalledWith(expect.objectContaining({ page: 0 })));
    expect(await screen.findByText("Lunch")).toBeVisible();
  });

  it("links the details icon to the related record", async () => {
    vi.mocked(getTransactions).mockResolvedValue({ ...page(), content: [{ ...row, description: "Chit payout", loanId: "plan-1", investmentKind: "CHIT" }] });
    renderReports();
    const link = await screen.findByRole("link", { name: "View details for Chit payout" });
    expect(link).toHaveAttribute("href", "/investments?loan=plan-1");
    expect(link).toHaveAttribute("title", "Details");
  });

  it("loads source, payment, and category options from their shared providers when needed", async () => {
    renderWithProviders(<ReportsPage />, {
      route: "/reports",
      initialSources: null,
      initialMethods: null,
      initialCategories: null,
    });

    await screen.findByText("Lunch");
    await waitFor(() => {
      expect(getSources).toHaveBeenCalledTimes(1);
      expect(getPaymentMethods).toHaveBeenCalledTimes(1);
      expect(getCategories).toHaveBeenCalledTimes(1);
    });

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Add transaction" }));
    const dialog = screen.getByRole("dialog", { name: "Add transaction" });
    await user.click(within(dialog).getByRole("combobox", { name: "Source" }));
    expect(screen.getByRole("option", { name: "HDFC Bank" })).toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: "HDFC Bank" }));
    await user.click(within(dialog).getByRole("combobox", { name: "Payment method" }));
    expect(screen.getByRole("option", { name: "UPI" })).toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: "UPI" }));
    await user.click(within(dialog).getByRole("combobox", { name: "Category" }));
    expect(screen.getByRole("option", { name: "Food" })).toBeInTheDocument();
  });

  it("shows paginated transaction cards with labels from shared data", async () => {
    renderReports();

    expect(await screen.findByText("Lunch")).toBeInTheDocument();

    expect(screen.getByText("Total income")).toBeVisible();
    expect(screen.getByText(/875[.]00/)).toBeVisible();
    expect(screen.getByText("Total expense")).toBeVisible();
    expect(screen.getByText(/620[.]75/)).toBeVisible();
    expect(screen.getByRole("region", { name: "Lunch" })).toBeVisible();
    expect(screen.getByText("Cafe")).not.toBeVisible();
    expect(screen.getByText("Food")).toBeInTheDocument();
    expect(screen.getByText("HDFC Bank")).toBeInTheDocument();
    expect(screen.getByText("UPI")).toBeInTheDocument();
    expect(screen.getByText("Showing 1–1 of 26 transactions")).toBeInTheDocument();
    const now = new Date();
    expect(getTransactions).toHaveBeenCalledWith({
      page: 0, size: 25,
      from: new Date(now.getFullYear(), now.getMonth(), 1).toISOString(),
      to: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999).toISOString().replace(".999Z", ".999999Z"),
    });
  });

  it("shows both daily values even when grouped totals are absent", async () => {
    vi.mocked(getTransactions).mockResolvedValue({
      ...page(), content: [row, { ...row, id: "pay", description: "Pay", amount: 35000, categoryId: "category-income" }],
    });
    renderReports();
    const day = await screen.findByRole("region", { name: /^Transactions on / });
    expect(day).toHaveTextContent("Income ₹35,000.00|Expense ₹250.50");
  });

  it("groups local days, shows full filtered totals and expands mobile row actions", async () => {
    const user = userEvent.setup();
    const today = new Date(2025, 11, 20, 12).toISOString();
    const yesterday = new Date(2025, 11, 19, 10).toISOString();
    vi.mocked(getTransactions).mockResolvedValue({
      ...page(),
      dailyTotals: {
        "2025-12-20": { income: 0, expense: 1740 },
        "2025-12-19": { income: 45000, expense: 0 },
      },
      content: [
        { ...row, createdAt: today },
        { ...row, id: "t2", description: "Groceries", createdAt: today },
        { ...row, id: "t3", description: "Pay", categoryId: "category-income", createdAt: yesterday },
      ],
    });
    renderReports();
    const days = await screen.findAllByRole("region", { name: /^Transactions on / });
    expect(days).toHaveLength(2);
    expect(within(days[0]).getByText("Saturday - 20 December 2025")).toBeInTheDocument();
    expect(within(days[0]).getByText("Sat - 20 Dec 25")).toBeInTheDocument();
    expect(within(days[0]).getAllByRole("listitem")).toHaveLength(2);
    expect(days[0]).toHaveTextContent("₹1,740.00");
    expect(days[1]).toHaveTextContent("₹45,000.00");
    const toggle = screen.getByRole("button", { name: "Actions for Lunch" });
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(within(screen.getByRole("region", { name: "Lunch" })).getByText("Cafe")).toBeVisible();
  });

  it("expands notes independently and omits the info button for blank notes", async () => {
    const user = userEvent.setup();
    vi.mocked(getTransactions).mockResolvedValue({
      ...page(), content: [row, { ...row, id: "2", description: "Dinner", additionalInfo: "Takeout" },
        { ...row, id: "3", description: "Snack", additionalInfo: "  " }],
    });
    renderReports();
    const toggle = await screen.findByRole("button", { name: "Additional notes for Lunch" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "Additional notes for Snack" })).not.toBeInTheDocument();
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Cafe")).toBeVisible();
    expect(screen.getByText("Takeout")).not.toBeVisible();
    await user.click(toggle);
    expect(screen.getByText("Cafe")).not.toBeVisible();
  });

  it.each([[-1780, /Shortfall/], [250, /Includes .* interest/]] as const)(
    "hides loan details until expanded even without notes (%s)", async (loanInterest, detail) => {
      const user = userEvent.setup();
      vi.mocked(getTransactions).mockResolvedValue({
        ...page(), content: [{ ...row, loanId: "plan", loanInterest, additionalInfo: null }],
      });
      renderReports();
      const toggle = await screen.findByRole("button", { name: "Additional notes for Lunch" });
      expect(screen.getByText(detail)).not.toBeVisible();
      await user.click(toggle);
      expect(screen.getByText(detail)).toBeVisible();
      await user.click(toggle);
      expect(screen.getByText(detail)).not.toBeVisible();
    },
  );

  it("loads the next page on demand", async () => {
    const user = userEvent.setup();
    vi.mocked(getTransactions).mockImplementation(async ({ page: number }) => page(number));
    renderReports();
    expect(await screen.findByText("This page · 21 Oct 2026")).toBeVisible();
    const initial = vi.mocked(getTransactions).mock.calls[0][0];
    vi.mocked(getTransactions).mockResolvedValueOnce({
      ...page(1), content: [{ ...row, createdAt: "2026-10-01T10:00:00Z" }],
    });
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("This page · 1 Oct 2026")).toBeVisible();

    await waitFor(() => expect(getTransactions).toHaveBeenLastCalledWith({ ...initial, page: 1 }));
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
  });

  it("locks cash payments and restores the bank selection when switching accounts", async () => {
    const user = userEvent.setup();
    renderReports();
    await user.click(await screen.findByRole("button", { name: "Edit Lunch" }));
    const dialog = screen.getByRole("dialog");
    await chooseOption(user, dialog, "Source", "Cash");
    expect(within(dialog).getByRole("textbox", { name: "Payment method" })).toHaveAttribute("readonly");
    await chooseOption(user, dialog, "Source", "HDFC Bank");
    expect(within(dialog).getByRole("combobox", { name: "Payment method" })).toHaveTextContent("UPI");
    await chooseOption(user, dialog, "Source", "Cash");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(vi.mocked(updateTransaction).mock.calls[0]?.[1]).toMatchObject({
      sourceId: "s-3", paymentId: "m-2",
    }));
  });

  it("posts required data, selected ids and an optional additional description", async () => {
    const user = userEvent.setup();
    renderReports();
    await screen.findByText("Lunch");
    await user.click(screen.getByRole("button", { name: "Add transaction" }));

    const dialog = screen.getByRole("dialog", { name: "Add transaction" });
    await user.type(within(dialog).getByRole("textbox", { name: "Description" }), "Coffee");
    await user.clear(within(dialog).getByRole("textbox", { name: "Amount (₹)" }));
    await user.type(within(dialog).getByRole("textbox", { name: "Amount (₹)" }), "80.25");
    await chooseOption(user, dialog, "Source", "HDFC Bank");
    await chooseOption(user, dialog, "Payment method", "UPI");
    await chooseOption(user, dialog, "Category", "Food");
    await user.type(within(dialog).getByRole("textbox", { name: "Additional information (optional)" }), "Takeaway");
    const dateField = within(dialog).getByRole("button", { name: /Transaction date and time/ });
    const expectedDate = new Date(dateField.getAttribute("data-value")!).toISOString();
    await user.click(within(dialog).getByRole("button", { name: "Save transaction" }));

    await waitFor(() => expect(createTransaction).toHaveBeenCalledTimes(1));
    expect(vi.mocked(createTransaction).mock.calls[0]?.[0]).toEqual({
      description: "Coffee",
      amount: 80.25,
      sourceId: "s-1",
      paymentId: "m-1",
      categoryId: "category-expense",
      currency: "INR",
      createdAt: expectedDate,
      additionalInfo: "Takeaway",
    });

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("shows the selected source balance and prevents expenses from exceeding it", async () => {
    const user = userEvent.setup();
    renderReports();
    await screen.findByText("Lunch");
    await user.click(screen.getByRole("button", { name: "Add transaction" }));

    const dialog = screen.getByRole("dialog", { name: "Add transaction" });
    await user.type(within(dialog).getByRole("textbox", { name: "Description" }), "Large purchase");
    await user.type(within(dialog).getByRole("textbox", { name: "Amount (₹)" }), "248820.01");
    await chooseOption(user, dialog, "Source", "HDFC Bank");
    expect(within(dialog).getByRole("status")).toHaveTextContent("Current source balance: ₹248,820.00");
    await chooseOption(user, dialog, "Payment method", "UPI");
    await chooseOption(user, dialog, "Category", "Food");

    expect(within(dialog).getByRole("alert")).toHaveTextContent("Expense amount cannot exceed the selected source balance.");
    await user.click(within(dialog).getByRole("button", { name: "Save transaction" }));
    expect(createTransaction).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("radio", { name: "Income" }));
    await chooseOption(user, dialog, "Category", "Salary");
    await user.click(within(dialog).getByRole("button", { name: "Save transaction" }));
    await waitFor(() => expect(createTransaction).toHaveBeenCalledTimes(1));
    expect(vi.mocked(createTransaction).mock.calls[0]?.[0].amount).toBe(248820.01);
  });

  it("checks the extra expense in paise when editing a previously paid transaction", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ReportsPage />, {
      route: "/reports", initialCategories: categories,
      initialSources: testSources.map(s => s.id === row.sourceId ? { ...s, balance: 0.01 } : s),
    });
    await user.click(await screen.findByRole("button", { name: "Edit Lunch" }));
    const dialog = within(screen.getByRole("dialog", { name: "Edit transaction" }));
    const amount = dialog.getByRole("textbox", { name: "Amount (₹)" });
    expect(dialog.queryByRole("alert")).toBeNull();
    fireEvent.change(amount, { target: { value: "250.52" } });
    await user.click(dialog.getByRole("button", { name: "Save changes" }));
    expect(dialog.getByRole("alert")).toHaveTextContent("negative balance");
    expect(updateTransaction).not.toHaveBeenCalled();
    fireEvent.change(amount, { target: { value: "250.51" } });
    await user.click(dialog.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(updateTransaction).toHaveBeenCalledWith(row.id,
      expect.objectContaining({ amount: 250.51 })));
  });

  it("edits a transaction and submits the updated fields", async () => {
    const user = userEvent.setup();
    const updatedSources = testSources.map((source) =>
      source.id === "s-1" ? { ...source, balance: 248569.5 } : source,
    );
    vi.mocked(getSources).mockResolvedValueOnce(updatedSources);
    renderReports();
    await screen.findByText("Lunch");
    await user.click(screen.getByRole("button", { name: "Edit Lunch" }));

    const dialog = screen.getByRole("dialog", { name: "Edit transaction" });
    const description = within(dialog).getByRole("textbox", { name: "Description" });
    await user.clear(description);
    await user.type(description, "Updated lunch");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(updateTransaction).toHaveBeenCalledTimes(1));
    expect(vi.mocked(updateTransaction).mock.calls[0]).toEqual([
      "txn-1",
      expect.objectContaining({
        description: "Updated lunch",
        amount: 250.5,
        sourceId: "s-1",
        paymentId: "m-1",
        categoryId: "category-expense",
      }),
    ]);
    await waitFor(() => expect(getSources).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole("button", { name: "Edit Lunch" }));
    expect(within(screen.getByRole("dialog", { name: "Edit transaction" })).getByRole("status"))
      .toHaveTextContent("Current source balance: ₹248,569.50");
  });

  it("formats whole amounts with two decimals while keeping cents editable", async () => {
    const user = userEvent.setup();
    renderReports();
    await screen.findByText("Lunch");
    await user.click(screen.getByRole("button", { name: "Add transaction" }));

    const dialog = screen.getByRole("dialog", { name: "Add transaction" });
    const amount = within(dialog).getByRole("textbox", { name: "Amount (₹)" });
    expect(amount).toHaveAttribute("type", "text");
    expect(amount).toHaveAttribute("inputmode", "decimal");
    expect(amount).toHaveAttribute("placeholder", "0.00");

    await user.type(amount, "80");
    await user.tab();
    expect(amount).toHaveValue("80.00");

    await user.clear(amount);
    await user.type(amount, "80.03");
    expect(amount).toHaveValue("80.03");
    await user.tab();
    expect(amount).toHaveValue("80.03");
  });

  it("confirms before deleting a transaction", async () => {
    const user = userEvent.setup();
    renderReports();
    await screen.findByText("Lunch");
    await user.click(screen.getByRole("button", { name: "Delete Lunch" }));

    const dialog = screen.getByRole("dialog", { name: "Delete transaction?" });
    expect(within(dialog).getByText("Lunch")).toBeInTheDocument();
    expect(deleteTransaction).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Delete transaction" }));
    await waitFor(() => expect(vi.mocked(deleteTransaction).mock.calls[0]?.[0]).toBe("txn-1"));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("uses the styled date and time picker to select a transaction date and time", async () => {
    const user = userEvent.setup();
    renderReports();
    await screen.findByText("Lunch");
    await user.click(screen.getByRole("button", { name: "Add transaction" }));

    const dialog = screen.getByRole("dialog", { name: "Add transaction" });
    const trigger = within(dialog).getByRole("button", { name: /Transaction date and time/ });
    const originalDate = trigger.getAttribute("data-value")!;
    const [year, month] = originalDate.split("T")[0].split("-").map(Number);
    const selectedDate = new Date(year, month - 1, 15);
    const dateLabel = new Intl.DateTimeFormat(undefined, { dateStyle: "full" }).format(selectedDate);
    await user.click(trigger);
    const picker = within(dialog).getByRole("dialog", { name: "Transaction date and time" });
    const dateButton = within(picker).getByRole("button", { name: dateLabel });
    await user.click(dateButton);
    await user.clear(within(picker).getByRole("textbox", { name: "Hour" }));
    await user.type(within(picker).getByRole("textbox", { name: "Hour" }), "09");
    await user.clear(within(picker).getByRole("textbox", { name: "Minute" }));
    await user.type(within(picker).getByRole("textbox", { name: "Minute" }), "30");
    await user.click(within(picker).getByRole("button", { name: "AM" }));

    const dateField = within(dialog).getByRole("button", { name: /Transaction date and time/ });
    expect(dateField).toHaveAttribute("data-value", `${originalDate.split("T")[0].slice(0, 8)}15T09:30`);
    expect(within(picker).getByRole("button", { name: "AM" })).toHaveAttribute("aria-pressed", "true");

    await user.click(within(picker).getByRole("button", { name: "PM" }));
    expect(dateField).toHaveAttribute("data-value", `${originalDate.split("T")[0].slice(0, 8)}15T21:30`);
    expect(within(picker).getByRole("button", { name: "PM" })).toHaveAttribute("aria-pressed", "true");

    const hourInput = within(picker).getByRole("textbox", { name: "Hour" });
    await user.clear(hourInput);
    await user.type(hourInput, "12");
    expect(dateField).toHaveAttribute("data-value", `${originalDate.split("T")[0].slice(0, 8)}15T12:30`);
    await user.click(within(picker).getByRole("button", { name: "AM" }));
    expect(dateField).toHaveAttribute("data-value", `${originalDate.split("T")[0].slice(0, 8)}15T00:30`);
  });

  it("limits category choices to the selected income or expense type", async () => {
    const user = userEvent.setup();
    renderReports();
    await screen.findByText("Lunch");
    await user.click(screen.getByRole("button", { name: "Add transaction" }));
    const dialog = screen.getByRole("dialog", { name: "Add transaction" });

    await user.click(within(dialog).getByRole("combobox", { name: "Category" }));
    expect(screen.getByRole("option", { name: "Food" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Salary" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: "Food" }));
    await user.click(within(dialog).getByRole("radio", { name: "Income" }));
    await user.click(within(dialog).getByRole("combobox", { name: "Category" }));
    expect(screen.getByRole("option", { name: "Salary" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Food" })).not.toBeInTheDocument();
  });

  it("requires the transaction fields but allows additional information to be omitted", async () => {
    const user = userEvent.setup();
    renderReports();
    await screen.findByText("Lunch");
    await user.click(screen.getByRole("button", { name: "Add transaction" }));
    const dialog = screen.getByRole("dialog", { name: "Add transaction" });

    await user.click(within(dialog).getByRole("button", { name: "Save transaction" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Complete all required fields");
    expect(createTransaction).not.toHaveBeenCalled();

    await user.type(within(dialog).getByRole("textbox", { name: "Description" }), "Coffee");
    await user.type(within(dialog).getByRole("textbox", { name: "Amount (₹)" }), "80");
    await chooseOption(user, dialog, "Source", "HDFC Bank");
    await chooseOption(user, dialog, "Payment method", "UPI");
    await chooseOption(user, dialog, "Category", "Food");
    await user.click(within(dialog).getByRole("button", { name: "Save transaction" }));

    await waitFor(() => expect(createTransaction).toHaveBeenCalledTimes(1));
    expect(vi.mocked(createTransaction).mock.calls[0]?.[0]).not.toHaveProperty("additionalInfo");
  });

  it("shows the API error if loading transactions fails", async () => {
    vi.mocked(getTransactions).mockRejectedValueOnce(new Error("offline"));
    renderReports();
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load transactions");
  });
});

async function chooseOption(
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  fieldName: string,
  optionName: string,
) {
  await user.click(within(dialog).getByRole("combobox", { name: fieldName }));
  await user.click(screen.getByRole("option", { name: optionName }));
}
