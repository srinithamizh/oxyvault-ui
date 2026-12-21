import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Button from "./Button";

describe("Button", () => {
  it("renders its label and defaults to the primary variant", () => {
    render(<Button>Add transaction</Button>);
    expect(screen.getByRole("button", { name: "Add transaction" })).toHaveAttribute("data-variant", "primary");
  });

  it("applies the requested variant and extra class names", () => {
    render(
      <Button variant="danger" className="w-full">
        Log out
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Log out" });
    expect(button).toHaveAttribute("data-variant", "danger");
    expect(button).toHaveClass("bg-danger", "w-full");
  });

  it("renders an icon before the label when provided", () => {
    const TestIcon = () => <svg data-testid="icon" />;
    render(<Button icon={TestIcon}>Add</Button>);
    expect(screen.getByRole("button", { name: "Add" })).toContainElement(screen.getByTestId("icon"));
  });

  it("preserves the accessible name and filter count for compact mobile actions", () => {
    const Icon = () => <svg />;
    render(<Button icon={Icon} mobileIconOnly badge={2}>Filters</Button>);
    expect(screen.getByRole("button", { name: "Filters" })).toHaveAttribute("title", "Filters");
    expect(screen.getByText("Filters")).toHaveClass("max-[800px]:sr-only");
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("keeps a visible label when an action has no icon", () => {
    render(<Button mobileIconOnly>Save</Button>);
    expect(screen.getByText("Save")).not.toHaveClass("max-[800px]:sr-only");
  });

  it("is type=button by default so it does not submit forms", () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute("type", "button");
  });

  it("calls onClick when clicked and not when disabled", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Go</Button>);
    await user.click(screen.getByRole("button", { name: "Go" }));
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <Button onClick={onClick} disabled>
        Go
      </Button>,
    );
    await user.click(screen.getByRole("button", { name: "Go" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
