import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Modal from "@/components/Modal/Modal";
import DropdownSelect from "./DropdownSelect";

function form(close: () => void) {
  return <Modal title="Add transaction" onClose={close}>
    <DropdownSelect label="Source" placeholder="Select account" options={[{ value: "cash", label: "Cash" }]}
      value="" onChange={vi.fn()} />
    <button type="button">Continue</button>
  </Modal>;
}

it("dismisses only the dropdown on the first Escape", async () => {
  const user = userEvent.setup();
  const close = vi.fn();
  render(form(close));
  const trigger = screen.getByRole("combobox");
  await user.click(trigger);
  expect(screen.getByRole("listbox")).toBeVisible();
  await user.keyboard("{Escape}");
  expect(close).not.toHaveBeenCalled();
  expect(trigger).toHaveFocus();
  expect(screen.queryByRole("listbox")).toBeNull();
  await user.keyboard("{Escape}");
  expect(close).toHaveBeenCalledOnce();
});

it("fits a long menu above a trigger near the mobile keyboard", async () => {
  const user = userEvent.setup();
  const viewport = Object.assign(new EventTarget(), { height: 220, offsetTop: 20, width: 320, offsetLeft: 0 });
  vi.stubGlobal("visualViewport", viewport);
  try {
    render(form(vi.fn()));
    const trigger = screen.getByRole("combobox");
    vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue(new DOMRect(20, 160, 280, 40));
    await user.click(trigger);
    expect(screen.getByRole("listbox")).toHaveStyle({ top: "156px", maxHeight: "128px" });
  } finally {
    vi.unstubAllGlobals();
  }
});

it("returns to the form tab order after the portaled menu", async () => {
  const user = userEvent.setup();
  render(form(vi.fn()));
  await user.click(screen.getByRole("combobox"));
  await user.click(screen.getByRole("option", { name: "Cash" }));
  await user.keyboard("{ArrowDown}");
  await waitFor(() => expect(screen.getByRole("option", { name: "Select account" })).toHaveFocus());
  await user.tab();
  expect(screen.getByRole("button", { name: "Continue" })).toHaveFocus();
  expect(screen.queryByRole("listbox")).toBeNull();
});
