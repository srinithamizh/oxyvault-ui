import DeleteLoan from "./DeleteLoan";
import type { Loan } from "./loans";
import { useId, useState, type ReactNode } from "react";
import { FiChevronDown, FiChevronUp } from "react-icons/fi";
import Button from "@/components/Button/Button";

interface Props {
  loan: Loan;
  type: string;
  selected: boolean;
  action?: ReactNode;
  children: ReactNode;
}

export default function LendingCard({ loan, type, selected, action, children }: Props) {
  const title = loan.name;
  const [open, setOpen] = useState(selected);
  const detailsId = useId();
  return <article aria-label={title} className={"mt-4 min-w-0 rounded-xl border p-4 " + (selected ? "border-accent" : "border-border")}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <h3 className="[overflow-wrap:anywhere]">{title}</h3>
        <span className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent-dark">{type}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 max-[800px]:w-full max-[800px]:flex-nowrap max-[800px]:justify-between
        max-[800px]:[&>button]:min-h-11 max-[800px]:[&>button]:gap-1 max-[800px]:[&>button]:whitespace-normal
        max-[800px]:[&>button]:px-1.5 max-[800px]:[&>button]:text-xs max-[800px]:[&_svg]:shrink-0
        max-[360px]:[&_svg]:hidden max-[360px]:[&_span]:[overflow-wrap:anywhere]">
        <Button variant="ghost" icon={open ? FiChevronUp : FiChevronDown} aria-expanded={open}
          aria-controls={detailsId} onClick={() => setOpen(!open)}>
          {open ? "Hide details" : "View details"}
        </Button>
        {action}
      </div>
    </div>
    <div id={detailsId} hidden={!open} className="mt-4 border-t border-border pt-4">
      {open && <>{children}<DeleteLoan loan={loan} /></>}
    </div>
  </article>;
}
