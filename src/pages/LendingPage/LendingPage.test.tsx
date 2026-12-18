import { Route, Routes } from "react-router";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/renderWithProviders";
import LendingPage, { InvestmentsPage } from "./LendingPage";
import { getInvestments, postInvestment, getLoans, postLoan, type Loan } from "./loans";

vi.mock("./loans", async original => ({
  ...await original<object>(), getLoans: vi.fn(), postLoan: vi.fn(), getInvestments: vi.fn(), postInvestment: vi.fn(),
}));

const loan: Loan = {
  id: "l1", name: "Personal loan", provider: "HDFC", direction: "CREDIT", principal: 100000, outstanding: 100000,
  payments: [], annualRate: 10.88, emi: 8832.57,
  installments: [{ sequenceNumber: 1, dueDate: "2026-12-01", principal: 7925.9, interest: 906.67 }],
};

function renderLending(route = "/credits-debits", options: Parameters<typeof renderWithProviders>[1] = {}) {
  return renderWithProviders(<Routes><Route path="/credits-debits/*" element={<LendingPage />} /></Routes>, { ...options, route });
}

beforeEach(() => vi.resetAllMocks());

it("requires a bank or cash account and method to post the next EMI", async () => {
  vi.mocked(getLoans).mockResolvedValue([loan]);
  vi.mocked(postLoan).mockResolvedValue(loan);
  const user = userEvent.setup();
  renderLending();
  const toggle = await screen.findByRole("button", { name: "View details" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByText("Outstanding principal")).not.toBeInTheDocument();
  await user.click(toggle);
  expect(screen.getByText("Outstanding principal")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "EMI schedule (1)" }));
  expect(screen.getByRole("cell", { name: "₹906.67" })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Mark paid" }));
  const form = within(screen.getByRole("dialog"));
  expect(form.getByRole("button", { name: "Confirm payment" })).toBeDisabled();
  await user.click(form.getByRole("combobox", { name: "Pay from" }));
  expect(screen.queryByRole("option", { name: /Regalia|Home Loan/ })).not.toBeInTheDocument();
  await user.click(screen.getByRole("option", { name: /HDFC Bank/ }));
  await user.click(form.getByRole("combobox", { name: "Payment method" }));
  await user.click(screen.getByRole("option", { name: "UPI" }));
  await user.click(form.getByRole("button", { name: "Confirm payment" }));
  expect(postLoan).toHaveBeenCalledWith(expect.objectContaining({
    installmentNumber: 1, movement: expect.objectContaining({ sourceId: "s-1", paymentId: "m-1" }),
  }), loan);
});

it("previews the fixed monthly EMI and supports flexible debits", async () => {
  vi.mocked(getLoans).mockResolvedValue([]);
  const user = userEvent.setup();
  renderLending();
  await user.click(await screen.findByRole("button", { name: "Add credit" }));
  await user.type(screen.getByLabelText("Loan amount (₹)"), "100000");
  await user.type(screen.getByLabelText("Annual interest (%)"), "10.88");
  expect(screen.getByText(/Estimated monthly EMI ₹8,832.57/)).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  await user.click(screen.getByRole("link", { name: "Debits" }));
  await user.click(screen.getByRole("button", { name: "Add debit" }));
  expect(screen.getByRole("radio", { name: "Flexible" })).toBeChecked();
  expect(screen.getByLabelText("Lent to")).toBeVisible();
  expect(screen.getByText(/Creates one expense/)).toBeVisible();
});

it("posts a flexible debit against cash and the chosen payment method", async () => {
  vi.mocked(getLoans).mockResolvedValue([]);
  vi.mocked(postLoan).mockResolvedValue({ ...loan, direction: "DEBIT", installments: [] });
  const user = userEvent.setup();
  renderLending("/credits-debits/debits");
  await user.click(await screen.findByRole("button", { name: "Add debit" }));
  const form = within(screen.getByRole("dialog"));
  await user.type(form.getByLabelText("Loan name"), "Books");
  await user.type(form.getByLabelText("Lent to"), "Sam");
  await user.type(form.getByLabelText("Loan amount (₹)"), "100");
  await user.click(form.getByRole("combobox", { name: "Pay from" }));
  await user.click(screen.getByRole("option", { name: /Cash/ }));
  expect(screen.getByRole("textbox", { name: "Payment method" })).toHaveValue("Cash");
  await user.click(form.getByRole("button", { name: "Add debit" }));
  expect(postLoan).toHaveBeenCalledWith(expect.objectContaining({
    name: "Books", provider: "Sam", principal: 100, direction: "DEBIT",
    movement: expect.objectContaining({ sourceId: "s-3", paymentId: "m-2" }),
  }), undefined);
});

it("opens the matching loan from Reports and shows its schedule", async () => {
  vi.mocked(getLoans).mockResolvedValue([loan, { ...loan, id: "other", name: "Other loan" }]);
  renderLending("/credits-debits?loan=l1");
  expect(await screen.findByRole("cell", { name: "₹906.67" })).toBeVisible();
  expect(screen.queryByText("Other loan")).not.toBeInTheDocument();
});

it("blocks a payment above the cash balance", async () => {
  vi.mocked(getLoans).mockResolvedValue([loan]);
  const user = userEvent.setup();
  renderLending("/credits-debits", { initialSources: [{ id: "cash", name: "Cash", type: "cash", balance: 100 }] });
  await user.click(await screen.findByRole("button", { name: "Mark EMI 1 paid" }));
  await user.click(screen.getByRole("combobox", { name: "Pay from" }));
  await user.click(screen.getByRole("option", { name: /Cash/ }));
  expect(screen.getByRole("textbox", { name: "Payment method" })).toHaveValue("Cash");
  expect(screen.getByRole("alert")).toHaveTextContent("Insufficient balance");
  expect(screen.getByRole("button", { name: "Confirm payment" })).toBeDisabled();
});

it("shares one loan request across subpages and follows debit links from Reports", async () => {
  vi.mocked(getLoans).mockResolvedValue([loan, { ...loan, id: "d1", name: "Books", direction: "DEBIT" }]);
  const user = userEvent.setup();
  renderLending("/credits-debits?loan=d1");
  expect(await screen.findByText("Books")).toBeVisible();
  expect(screen.getByRole("link", { name: "Debits" })).toHaveAttribute("aria-current", "page");
  expect(screen.queryByText("Personal loan")).not.toBeInTheDocument();
  await user.click(screen.getByRole("link", { name: "Credits" }));
  expect(screen.getByText("Personal loan")).toBeVisible();
  expect(screen.queryByText("Books")).not.toBeInTheDocument();
  await user.click(screen.getByRole("link", { name: "Debits" }));
  expect(screen.getByText("Books")).toBeVisible();
  expect(getLoans).toHaveBeenCalledTimes(1);
});

it("switches investment types and previews RD interest without increasing the first payment", async () => {
  vi.mocked(getInvestments).mockResolvedValue([]);
  const user = userEvent.setup();
  renderWithProviders(<InvestmentsPage />, { route: "/investments" });
  await user.click(await screen.findByRole("button", { name: "Add investment" }));
  await user.click(screen.getByRole("radio", { name: "RD" }));
  await user.type(screen.getByLabelText("Contribution amount (₹)"), "100");
  await user.type(screen.getByLabelText("Expected total interest (₹)"), "50");
  expect(screen.getByText("Expected payout ₹1,250")).toBeVisible();
  expect(screen.getByText(/Creates one expense/)).toHaveTextContent("₹100");
  await user.click(screen.getByRole("combobox", { name: "Frequency" }));
  await user.click(screen.getByRole("option", { name: "Weekly" }));
  expect(screen.getByText(/Matures/)).toBeVisible();
  await user.click(screen.getByRole("radio", { name: "FD" }));
  expect(screen.getByLabelText("Maturity date")).toBeVisible();
  expect(screen.queryByLabelText("Number of contributions")).not.toBeInTheDocument();
  await user.click(screen.getByRole("radio", { name: "Savings Scheme" }));
  expect(screen.getByLabelText("Organiser")).toBeVisible();
  expect(screen.getByLabelText("Term (months)")).toBeVisible();
  expect(screen.queryByRole("combobox", { name: "Frequency" })).not.toBeInTheDocument();
});

it("records a variable chit contribution as an expense and offers payout after the last payment", async () => {
  const chit: Loan = { ...loan, name: "Chit savings", direction: "DEBIT", kind: "CHIT",
    installments: [], startDate: "2024-01-31", maturityDate: "2099-03-31", firstContribution: 100,
    principal: 100, outstanding: 100, contributionCount: 2, frequency: "MONTHLY", expectedInterest: 25 };
  vi.mocked(getInvestments).mockResolvedValue([chit]);
  vi.mocked(postInvestment).mockResolvedValue({ ...chit, principal: 250, outstanding: 250, payments: [
    { transactionId: "t2", contributionNumber: 2, paidOn: "2024-02-29", account: "Cash", method: "Cash", principal: 150, interest: 0 },
  ] });
  const user = userEvent.setup();
  renderWithProviders(<InvestmentsPage />, { route: "/investments" });
  await user.click(await screen.findByRole("button", { name: "Add contribution" }));
  const form = within(screen.getByRole("dialog"));
  await user.type(form.getByLabelText("Contribution amount (₹)"), "150");
  await user.click(form.getByRole("combobox", { name: "Pay from" }));
  await user.click(screen.getByRole("option", { name: /Cash/ }));
  expect(screen.getByRole("textbox", { name: "Payment method" })).toHaveValue("Cash");
  await user.click(form.getByRole("button", { name: "Confirm payment" }));
  expect(postInvestment).toHaveBeenCalledWith(expect.objectContaining({ contributionNumber: 2, principal: 150 }), chit);
  await user.click(screen.getByText("Contribution history"));
  const history = within(screen.getByRole("table", { name: "Contribution history for Chit savings" }));
  expect(history.getByRole("row", { name: /First deposit.*₹100/ })).toBeVisible();
  expect(history.getByRole("row", { name: /#2.*Cash Cash ₹150/ })).toBeVisible();
  expect(history.getByRole("row", { name: "Total deposited ₹250" })).toBeVisible();
  await user.click(await screen.findByRole("button", { name: "Record payout" }));
  const receipt = screen.getByLabelText("Actual amount received (₹)");
  expect(screen.queryByLabelText("Actual interest (₹)")).not.toBeInTheDocument();
  await user.type(receipt, "275");
  expect(screen.getByText("Net interest +₹25")).toBeVisible();
  await user.clear(receipt);
  await user.type(receipt, "250");
  expect(screen.getByText("Break-even ₹0")).toBeVisible();
  await user.clear(receipt);
  await user.type(receipt, "240.75");
  expect(screen.getByText("Shortfall −₹9.25")).toBeVisible();
  expect(screen.getByText(/Creates one income/)).toHaveTextContent("₹240.75");
  expect(screen.getByLabelText("Payout date")).toHaveAttribute("min", "2024-02-29");
  await user.click(screen.getByRole("combobox", { name: "Receive into" }));
  await user.click(screen.getByRole("option", { name: /Cash/ }));
  expect(screen.getByRole("textbox", { name: "Payment method" })).toHaveValue("Cash");
  await user.click(screen.getByRole("button", { name: "Confirm payout" }));
  expect(postInvestment).toHaveBeenLastCalledWith({ movement: expect.any(Object), payout: true, receivedAmount: 240.75 }, expect.any(Object));
});

it.each(["FD", "RD"] as const)("keeps a fully funded %s locked before maturity", async kind => {
  vi.mocked(getInvestments).mockResolvedValue([{ ...loan, direction: "DEBIT", kind, installments: [],
    startDate: "2024-01-31", maturityDate: "2099-03-31", firstContribution: 100000, contributionCount: 1 }]);
  renderWithProviders(<InvestmentsPage />, { route: "/investments" });
  const user = userEvent.setup();
  expect(await screen.findByRole("button", { name: "Record payout" })).toBeDisabled();
  expect(screen.queryByText("Contribution history")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "View details" }));
  expect(screen.getByText("Contribution history")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Hide details" }));
  expect(screen.queryByText("Contribution history")).not.toBeInTheDocument();
});

it.each(["MF", "SIP"])("creates a %s without a guaranteed interest amount", async kind => {
  vi.mocked(getInvestments).mockResolvedValue([]);
  vi.mocked(postInvestment).mockResolvedValue({ ...loan, kind: "MF", direction: "DEBIT", installments: [],
    firstContribution: 500, contributionCount: 1, startDate: "2026-01-01" });
  const user = userEvent.setup();
  renderWithProviders(<InvestmentsPage />, { route: "/investments" });
  await user.click(await screen.findByRole("button", { name: "Add investment" }));
  const form = within(screen.getByRole("dialog"));
  await user.click(form.getByRole("radio", { name: kind }));
  await user.type(form.getByLabelText("Investment name"), "My fund");
  await user.type(form.getByLabelText("Bank or provider"), "Fund house");
  await user.type(form.getByLabelText(kind === "MF" ? "Investment amount (₹)" : "Contribution amount (₹)"), "500");
  expect(form.queryByLabelText("Expected total interest (₹)")).not.toBeInTheDocument();
  expect(form.queryByLabelText("Maturity date")).not.toBeInTheDocument();
  await user.click(form.getByRole("combobox", { name: "Pay from" }));
  await user.click(screen.getByRole("option", { name: /Cash/ }));
  await user.click(form.getByRole("button", { name: "Add investment" }));
  expect(postInvestment).toHaveBeenCalledWith(expect.objectContaining({
    kind, principal: 500, ...(kind === "SIP" ? { frequency: "MONTHLY", contributionCount: 12 } : {}),
  }), undefined);
});
