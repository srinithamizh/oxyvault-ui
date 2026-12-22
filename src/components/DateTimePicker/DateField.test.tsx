import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DateField from "./DateField";

it("honours date limits and writes a leap day into the parent form", async () => {
  const user = userEvent.setup();
  render(<form aria-label="Loan"><DateField type="date" name="due" label="Payment date"
    defaultValue="2028-02-28" required min="2028-02-27" max="2028-02-29" /></form>);
  await user.click(screen.getByRole("button", { name: /Payment date/ }));
  const calendar = within(screen.getByRole("dialog"));
  expect(calendar.getByText("26")).toBeDisabled();
  expect(calendar.getByRole("button", { name: "Next month" })).toBeDisabled();
  expect(calendar.queryByText("Clear")).toBeNull();
  await user.keyboard("{ArrowRight}{Enter}");
  expect(new FormData(screen.getByRole("form") as HTMLFormElement).get("due")).toBe("2028-02-29");
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("selects a month across years without requiring a day", async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<DateField type="month" value="2026-12" label="Budget month" required onChange={change} />);
  await user.click(screen.getByRole("button", { name: /Budget month/ }));
  await user.click(screen.getByText("2026"));
  await user.click(screen.getByRole("button", { name: "Next 12 years" }));
  await user.click(screen.getByText("2028"));
  await user.click(screen.getByRole("button", { name: "March 2028" }));
  expect(change).toHaveBeenCalledWith("2028-03");
});

it("dismisses without changing the date and allows clearing an optional deadline", async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<DateField type="date" label="Deadline" value="2027-03-01" onChange={change} />);
  const trigger = screen.getByRole("button", { name: /Deadline/ });
  await user.click(trigger);
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(change).not.toHaveBeenCalled();
  await user.click(trigger);
  await user.click(screen.getByText("Clear"));
  expect(change).toHaveBeenCalledWith("");
});
