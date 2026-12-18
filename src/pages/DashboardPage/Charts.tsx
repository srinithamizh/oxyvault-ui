import { useState, type ReactNode } from "react";
import Card from "@/components/Card/Card";
import { formatCurrency as money } from "@/utils/formatCurrency/formatCurrency";
import { currentWeek, localDay, type Dashboard, type Day } from "./dashboard";

const green = "var(--success-text)";
const red = "var(--danger)";
const colors = [red, "#a51d30", "#ff9999", "#d12d40", "#781725", "#ff7575", "#b94444"];
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 2 });
const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function Dot({ color }: { color: string }) {
  return <span className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: color }} />;
}

function Plot({ max, children }: { max: number; children: ReactNode }) {
  return <div className="mt-7 mb-10 flex h-52 gap-3 text-xs text-muted sm:h-60">
    <div className="flex flex-col justify-between text-right tabular-nums">
      {[4, 3, 2, 1, 0].map(i => <span key={i} className="relative -top-2 h-0">₹{compact.format(max * i / 4)}</span>)}
    </div>
    <div className="relative min-w-0 flex-1">
      {[0, 25, 50, 75, 100].map(y => <div key={y} className="absolute w-full border-t border-dashed border-border" style={{ top: y + "%" }} />)}
      {children}
    </div>
  </div>;
}

function ceiling(value: number) {
  if (!value) return 4;
  const step = 10 ** Math.floor(Math.log10(value / 4));
  return 4 * step * Math.ceil(value / (4 * step));
}

function Trend({ days }: { days: Day[] }) {
  const [selected, select] = useState<number | null>(null);
  const max = ceiling(Math.max(...days.flatMap(d => [d.income, d.expense])));
  const active = selected === null ? undefined : days[selected];
  const x = (i: number) => (i + 0.5) / days.length * 100;
  return <Card className="min-w-0">
    <div className="flex flex-wrap justify-between gap-3">
      <div><h2>Income vs Expense</h2><p className="text-sm text-muted">This month · Includes full savings payouts · Excludes loan principal</p></div>
      <div className="flex gap-5 text-sm text-muted">
        <span className="text-success-text"><Dot color={green} /> Income</span><span className="text-danger"><Dot color={red} /> Expense</span>
      </div>
    </div>
    <Plot max={max}>
      <svg aria-hidden="true" className="absolute size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
        {(["income", "expense"] as const).map(key => {
          const color = key === "income" ? green : red;
          const points = days.map((day, i) => x(i) + "," + (100 - day[key] / max * 100)).join(" ");
          return <g key={key}>
            <defs><linearGradient id={key} x2="0" y2="1">
              <stop stopColor={color} stopOpacity=".18" /><stop offset="1" stopColor={color} stopOpacity=".01" />
            </linearGradient></defs>
            <polygon points={x(0) + ",100 " + points + " " + x(days.length - 1) + ",100"} fill={"url(#" + key + ")"} />
            <polyline points={points} fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </g>;
        })}
      </svg>
      <div className="absolute inset-0 flex" onPointerLeave={event => {
        if (event.pointerType === "mouse") select(null);
      }} onKeyDown={event => {
        if (event.key === "Escape") select(null);
      }}>
        {days.map((day, i) => <button key={day.date} className="relative min-w-0 flex-1 p-0"
          aria-label={day.date + ", income " + money(day.income) + ", expense " + money(day.expense)}
          onFocus={() => select(i)} onBlur={() => select(null)} onClick={() => select(i)} onPointerEnter={() => select(i)}>
          {selected === i && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/2 border-l border-dashed border-muted" />}
          {(i === days.length - 1 || (i % Math.ceil(days.length / 6) === 0 && days.length - 1 - i >= Math.ceil(days.length / 10))) &&
            <span className="absolute top-full left-1/2 mt-2 -translate-x-1/2">{localDay(day).getDate()}</span>}
          {(days.length < 9 || i === selected) && (["income", "expense"] as const).map(key =>
            <span key={key} className="absolute left-1/2 size-2 -translate-1/2 rounded-full" style={{
              top: (100 - day[key] / max * 100) + "%", background: key === "income" ? green : red,
            }} />)}
        </button>)}
      </div>
      {active && selected !== null && <div role="tooltip"
        className="pointer-events-none absolute z-10 w-48 max-w-full rounded-xl border border-border bg-surface p-3 shadow-card"
        style={{
          left: "clamp(0px, calc(" + x(selected) + "% - 6rem), 100% - 12rem)",
          ...(Math.max(active.income, active.expense) > max / 2 ? { bottom: 0 } : { top: 0 }),
        }}>
        <strong>{localDay(active).toLocaleDateString("en-IN", { day: "numeric", month: "long" })}</strong>
        {(["income", "expense"] as const).map(key => (
          <div key={key} className="mt-1 flex flex-wrap items-center justify-between gap-x-2" style={{ color: key === "income" ? green : red }}>
            <span className="capitalize"><Dot color={key === "income" ? green : red} /> {key}</span>
            <strong className="tabular-nums [overflow-wrap:anywhere]">{money(active[key])}</strong>
          </div>
        ))}
      </div>}
    </Plot>
  </Card>;
}

function Categories({ categories }: Pick<Dashboard, "categories">) {
  const total = categories.reduce((sum, c) => sum + c.amount, 0);
  let offset = 0;
  const stops = categories.map((c, i) => {
    const start = offset;
    offset += c.amount / total * 100;
    return colors[i % colors.length] + " " + start + "% " + offset + "%";
  });
  return <Card className="min-w-0">
    <h2>Expense by Category</h2><p className="text-sm text-muted">This month</p>
    <div className="mx-auto my-5 grid size-44 place-items-center rounded-full"
      style={{ background: total ? "conic-gradient(" + stops.join(",") + ")" : "var(--border)" }}>
      <div className="grid size-32 place-content-center rounded-full bg-surface text-center">
        <span className="text-xs text-muted">Total spent</span><strong className="text-danger" title={money(total)}>₹{compact.format(total)}</strong>
      </div>
    </div>
    <ul className="max-h-40 space-y-2 overflow-auto text-sm">
      {categories.map((c, i) => <li key={c.id} className="flex items-center gap-2">
        <Dot color={colors[i % colors.length]} /><span className="truncate text-muted">{c.name}</span>
        <strong className="ml-auto text-danger">{money(c.amount)}</strong>
      </li>)}
    </ul>
    {!total && <p className="text-center text-sm text-muted">No expenses this month</p>}
  </Card>;
}

function Weekly({ days }: { days: Day[] }) {
  const week = currentWeek(days);
  const max = ceiling(Math.max(...week.map(d => d?.expense ?? 0)));
  return <Card className="min-w-0">
    <h2>Weekly Expenses</h2><p className="text-sm text-muted">This week · Monday to Sunday</p>
    <Plot max={max}>
      <div className="absolute inset-0 flex items-end justify-around">
        {week.map((day, i) => <div key={labels[i]} className="group relative flex h-full w-[10%] items-end" tabIndex={day ? 0 : undefined}
          aria-label={labels[i] + (day ? " " + money(day.expense) : " unavailable")} role="img">
          {day && <div className="w-full rounded-t-md" style={{ background: red, height: day.expense / max * 100 + "%" }} />}
          {day && <span className={"absolute top-1 z-10 hidden text-danger rounded-lg border border-border bg-surface p-2 group-hover:block group-focus:block " + (i > 3 ? "right-0" : "left-0")}>{money(day.expense)}</span>}
          <span className={"absolute top-full mt-2 w-full text-center " + (day ? "" : "opacity-50")}>{labels[i]}</span>
        </div>)}
      </div>
    </Plot>
  </Card>;
}

export default function Charts({ data }: { data: Dashboard }) {
  return <>
    <Trend days={data.days} />
    <div className="grid gap-5 lg:grid-cols-2">
      <Categories categories={data.categories} />
      <Weekly days={data.days} />
    </div>
  </>;
}
