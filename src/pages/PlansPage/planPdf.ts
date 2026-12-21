import type { CellHookData } from "jspdf-autotable";
import { itemHistory } from "./itemHistory";
import { renderPdf } from "../ReportsPage/statementPdf";
import { money } from "../ReportsPage/statement";
import type { Item, Plan } from "./PlansPage";

const clean = (value: string) => value.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, " ");
const paise = (value: number) => BigInt(value.toFixed(2).replace(".", ""));
const date = (value: string) => new Date(value).toLocaleDateString("en-GB", { dateStyle: "medium" });
const green = "#286C48", red = "#AF372A", ink = "#1E2E2A", muted = "#596660";
const widths = [228, 122, 116, 106, 106, 96];

interface PlanRow {
  type: "item" | "history" | "total";
  cells: string[];
  detail?: string;
  refund?: boolean;
}

function planTable(rows: PlanRow[]) {
  return {
    rightAlignAmounts: true,
    parse({ cell, row, column, section, doc }: CellHookData) {
      const col = column.index;
      const style = cell.styles;
      if (section === "head") {
        Object.assign(style, { halign: "left", fillColor: ink, cellPadding: 10, fontSize: 9 });
        return;
      }
      const record = rows[row.index];
      const child = record.type === "history";
      style.fillColor = record.type === "item" ? "#F2F6F4" : "#FFFFFF";
      style.fontStyle = child ? "normal" : "bold";
      style.cellPadding = { top: 9, bottom: 9, left: child && col === 0 ? 38 : 10, right: 10 };
      style.fontSize = child ? 10 : 10.5;
      style.textColor = child && col === 0 ? muted : ink;
      if (col >= 3 && cell.text[0]) {
        if (!child && col === 4) style.textColor = green;
        if (!child && col === 5) style.textColor = cell.text[0] === "0.00" ? muted : red;
        if (record.refund && col === 4) {
          cell.text[0] = "-" + cell.text[0];
          style.textColor = green;
        }
        doc.setFont("helvetica", style.fontStyle).setFontSize(style.fontSize);
        style.fontSize *= Math.min(1, (widths[col] - 21) / doc.getTextWidth(cell.text[0]));
      }
      if (record.type === "item" && col === 1) cell.text = [""];
      if (col === 0 && record.detail) {
        const title = record.cells[0];
        const titleWidth = doc.setFont("helvetica", "bold").setFontSize(10.5).getTextWidth(title);
        const detailWidth = doc.setFont("helvetica", "normal").setFontSize(9).getTextWidth(record.detail);
        if (/[^ -~·]/.test(title + record.detail) || titleWidth + detailWidth > widths[0] - 32) {
          cell.text = [title, record.detail];
        }
      }
    },
    draw({ cell, row, column, section, doc }: CellHookData) {
      const { x, y, width, height } = cell;
      const col = column.index;
      const mid = y + height / 2;
      if (section === "head") {
        if (col) doc.setDrawColor("#50615C").setLineWidth(0.4).line(x, y, x, y + height);
        return;
      }
      const record = rows[row.index];
      const summary = record.type === "total";
      doc.setDrawColor(summary ? ink : record.type === "item" ? "#C8D4CE" : "#DBE4DF")
        .setLineWidth(summary ? 1.5 : record.type === "item" ? 1 : 0.5).line(x, y, x + width, y);
      if (col === 0 && record.type === "history") {
        doc.setDrawColor(muted).setLineWidth(0.6).lines([[0, 7], [8, 0], [-2, -2], [2, 2], [-2, 2]], x + 26, mid - 5);
      }
      if (record.type !== "item") return;
      if (col === 0 && record.detail && cell.text.length === 1 && cell.text[0]) {
        const offset = doc.setFont("helvetica", "bold").setFontSize(10.5).getTextWidth(record.cells[0]);
        doc.setFont("helvetica", "normal").setTextColor(muted).setFontSize(9)
          .text("· " + record.detail, x + 10 + offset + 4, mid + 3.5);
      }
      if (col === 1) {
        const label = record.cells[1];
        const settled = label === "Settled";
        doc.setFont("helvetica", "bold").setFontSize(9);
        doc.setFillColor(settled ? "#E0F0E7" : "#FFF0D7")
          .roundedRect(x + 10, mid - 7.5, doc.getTextWidth(label) + 16, 15, 7.5, 7.5, "F");
        doc.setTextColor(settled ? green : "#885111").text(label, x + 18, mid + 3);
      }
    },
  };
}

function planMetric(label: string, amount: bigint, icon: "in" | "out" | "clock") {
  const [color, background] = amount === 0n ? ["#6E7975", "#E9EFEC"]
    : icon === "clock" ? ["#925300", "#FDF0D6"]
    : icon === "in" ? [green, "#E0EFE6"] : [red, "#F4E3DF"];
  return { label, value: money(amount), icon, color, background };
}

export function planPdf(name: string, items: Item[], generated: Date, planStatus: Plan["status"] = "ACTIVE") {
  const closed = planStatus !== "ACTIVE";
  const paid = { INCOME: 0n, EXPENSE: 0n };
  const due = { INCOME: 0n, EXPENSE: 0n };
  const rows: PlanRow[] = [];
  const mixed = items.some(i => i.kind === "INCOME") && items.some(i => i.kind === "EXPENSE");
  // Subtotal each direction separately. History rows explain the net amounts and never add to them.
  for (const kind of ["INCOME", "EXPENSE"] as const) {
    const group = items.filter(item => item.kind === kind);
    if (!group.length) continue;
    let total = 0n, outstanding = 0n, refunds = 0n;
    const income = kind === "INCOME";
    for (const item of group) {
      const remaining = paise(item.remaining);
      const refund = paise(item.refundDue);
      total += paise(item.total);
      paid[kind] += paise(item.netPaid);
      due.INCOME += refund;
      due[kind] += remaining;
      outstanding += remaining;
      refunds += refund;
      const status = refund ? "Refund due" : remaining ? "Pending" : "Settled";
      const categories = new Set(item.entries.filter(e => e.kind === kind).map(e => clean(e.category)));
      rows.push({
        type: "item", detail: [income ? "Income" : "Expense", ...categories].join(" · "),
        cells: [clean(item.title), status, remaining && item.dueDate ? "Due " + date(item.dueDate + "T00:00:00") : "",
          paise(item.total).toString(), paise(item.netPaid).toString(), (refund || remaining).toString()],
      });
      for (const entry of itemHistory(item).reverse()) {
        if ("revised" in entry) {
          rows.push({ type: "history", cells: ["Cost adjusted", "From " + money(paise(entry.previous)),
            date(entry.createdAt), paise(entry.revised).toString(), "", ""] });
        } else {
          const returned = entry.kind !== kind;
          rows.push({ type: "history", refund: returned, cells: [returned ? "Refund" : income ? "Receipt" : "Payment",
            clean(entry.source), date(entry.createdAt), "", paise(entry.amount).toString(), ""] });
        }
      }
    }
    rows.push({ type: "total", cells: [mixed ? (income ? "Income total" : "Expense total") : "Grand total",
      "", "", total.toString(), paid[kind].toString(), outstanding.toString()] });
    if (refunds) {
      rows.push({ type: "total", cells: ["Refunds to receive", "", "", "", "", refunds.toString()] });
    }
  }
  return renderPdf({
    title: closed ? (planStatus === "COMPLETED" ? "Expense Plan - Completed" : "Expense Plan - Cancelled") : "Expense Plan", subtitle: clean(name), generated,
    metrics: [
      planMetric("Income received", paid.INCOME, "in"),
      planMetric("Expense paid", paid.EXPENSE, "out"),
      planMetric(closed ? "Unreceived at close" : "To receive", due.INCOME, "clock"),
      planMetric(closed ? "Unpaid at close" : "To pay", due.EXPENSE, "clock"),
    ],
    headings: ["Item / payment", "Status / source", "Date", "Total", "Paid", "Due"],
    widths, amountColors: [ink, green, red], tableStyle: planTable(rows),
    body: rows.map(row => row.cells),
  });
}
