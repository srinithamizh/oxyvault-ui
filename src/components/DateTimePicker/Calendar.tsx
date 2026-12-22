import { pad, dateKey } from "./dateUtils";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { FiChevronDown, FiChevronLeft, FiChevronRight, FiX } from "react-icons/fi";

interface Props {
  label: string;
  value: string;
  monthOnly?: boolean;
  min?: string;
  max?: string;
  clearable?: boolean;
  onSelect: (value: string) => void;
  close: () => void;
  children?: ReactNode;
}

const shortMonth = new Intl.DateTimeFormat(undefined, { month: "short" });
const fullDate = new Intl.DateTimeFormat(undefined, { dateStyle: "full" });
const monthYear = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });
const weekday = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const navigation = "grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg disabled:cursor-default disabled:opacity-30";

export default function Calendar({ label, value, min, max, monthOnly, clearable, onSelect, close, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const today = dateKey(new Date()).slice(0, monthOnly ? 7 : 10);
  const initial = value || today;
  const start = min && initial < min ? min : max && initial > max ? max : initial;
  const [cursor, setCursor] = useState(start.slice(0, 7));
  const [view, setView] = useState<"day" | "month" | "year">(monthOnly ? "month" : "day");
  const [year, month] = cursor.split("-").map(Number);
  const first = new Date(cursor + "-01T12:00:00");
  const block = Math.floor(year / 12) * 12;
  const title = view === "day" ? monthYear.format(first) : view === "month" ? String(year) : block + " – " + (block + 11);
  const allowed = (key: string) => (!min || key >= min.slice(0, key.length)) && (!max || key <= max.slice(0, key.length));
  const move = (direction: number) => {
    const copy = new Date(first);
    copy.setMonth(month - 1 + direction * (view === "day" ? 1 : view === "month" ? 12 : 144));
    const next = dateKey(copy).slice(0, 7);
    const nextYear = copy.getFullYear();
    if (view === "year") {
      const base = block + 12 * direction;
      const low = Math.max(base, Number(min?.slice(0, 4) || 1));
      return low <= Math.min(base + 11, Number(max?.slice(0, 4) || 9999)) ? String(low).padStart(4, "0") + "-01" : "";
    }
    return nextYear > 0 && nextYear <= 9999 && allowed(view === "day" ? next : next.slice(0, 4)) ? next : "";
  };

  useLayoutEffect(() => {
    const panel = dialog.current!;
    // The browser top layer keeps the grid outside the parent form's scroll clipping.
    if (panel.showModal) panel.showModal();
    else panel.open = true;
    return () => panel.close?.();
  }, []);

  useLayoutEffect(() => {
    const panel = dialog.current!;
    const item = panel.querySelector<HTMLButtonElement>("[data-cell][aria-pressed=true]:enabled")
      ?? panel.querySelector<HTMLButtonElement>("[data-cell][aria-current]:enabled")
      ?? panel.querySelector<HTMLButtonElement>("[data-cell]:enabled");
    item?.focus({ preventScroll: true });
  }, [cursor, view]);

  function cell(key: string, text: string, name: string) {
    const selected = value.startsWith(key);
    const current = today.startsWith(key);
    const disabled = !allowed(key) || key.startsWith("0000") || (view === "year" && Number(key) > 9999);
    return <button key={key} data-cell type="button" aria-label={name} aria-pressed={selected}
      aria-current={current ? "date" : undefined} disabled={disabled}
      onClick={() => {
        if (view === "year") {
          setCursor(key + "-" + pad(month));
          setView("month");
        } else if (view === "month" && !monthOnly) {
          setCursor(key);
          setView("day");
        } else onSelect(key);
      }}
      className={"grid min-w-0 place-items-center rounded-xl text-sm font-medium tabular-nums transition-colors disabled:cursor-default disabled:opacity-30 " +
        (view === "day" ? "h-10 " : "h-12 ") +
        (selected ? "bg-accent text-white font-bold" : current ? "bg-accent-soft text-accent-dark ring-1 ring-inset ring-accent" :
          "text-fg enabled:hover:bg-surface-2")}>{text}</button>;
  }

  const unit = view === "day" ? "month" : view === "month" ? "year" : "12 years";
  return <dialog ref={dialog} aria-label={label} onCancel={e => { e.preventDefault(); close(); }}
    onKeyDown={e => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
      if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault();
    }}
    onClick={e => { if (e.target === e.currentTarget) close(); }}
    className="fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] w-[min(22rem,calc(100vw-1.5rem))] max-w-none overflow-y-auto overscroll-contain rounded-[17px] border border-border bg-surface p-0 text-fg shadow-card backdrop:bg-black/45 backdrop:backdrop-blur-sm">
    <div className="p-4 max-[360px]:p-3">
      <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
        <span className="text-xs font-semibold text-muted">{label}</span>
        <button type="button" className={navigation} aria-label="Close calendar" onClick={close}><FiX size={18} /></button>
      </div>
      <div className="my-2 flex items-center justify-between">
        <button type="button" className={navigation} aria-label={"Previous " + unit} disabled={!move(-1)} onClick={() => setCursor(move(-1))}><FiChevronLeft size={19} /></button>
        <button type="button" className="flex items-center gap-2 rounded-lg px-2 py-2 font-display font-bold hover:bg-surface-2"
          onClick={() => setView(view === "month" ? "year" : "month")}>
          <span aria-live="polite">{title}</span><FiChevronDown size={14} className="text-muted" />
        </button>
        <button type="button" className={navigation} aria-label={"Next " + unit} disabled={!move(1)} onClick={() => setCursor(move(1))}><FiChevronRight size={19} /></button>
      </div>
      <div className={"grid gap-1 text-center " + (view === "day" ? "grid-cols-7" : "grid-cols-3")}
        onKeyDown={e => {
          const columns = view === "day" ? 7 : 3;
          const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: columns, ArrowUp: -columns }[e.key];
          if (!delta) return;
          e.preventDefault();
          const cells = Array.from(e.currentTarget.querySelectorAll("button"));
          cells[cells.indexOf(e.target as HTMLButtonElement) + delta]?.focus();
        }}>
        {view === "day" && <>
          {Array.from({ length: 7 }, (_, i) => <span key={i} className="py-2 text-[11px] font-semibold text-muted">{weekday.format(new Date(2024, 0, 7 + i))}</span>)}
          {Array.from({ length: first.getDay() }, (_, i) => <span key={i} />)}
          {Array.from({ length: new Date(year, month, 0).getDate() }, (_, i) => {
            const key = cursor + "-" + pad(i + 1);
            return cell(key, String(i + 1), fullDate.format(new Date(key + "T12:00:00")));
          })}
        </>}
        {view === "month" && Array.from({ length: 12 }, (_, i) => {
          const key = cursor.slice(0, 4) + "-" + pad(i + 1);
          const date = new Date(key + "-01T12:00:00");
          return cell(key, shortMonth.format(date), monthYear.format(date));
        })}
        {view === "year" && Array.from({ length: 12 }, (_, i) => {
          const key = String(block + i).padStart(4, "0");
          return cell(key, key, key);
        })}
      </div>
      {children}
      <div className="mt-3 flex items-center justify-between border-t border-border pt-2 text-sm font-semibold">
        <button type="button" className="rounded-lg px-2 py-2 text-accent-dark hover:bg-accent-soft disabled:opacity-30"
          disabled={!allowed(today)} onClick={() => { setCursor(today.slice(0, 7)); setView(monthOnly ? "month" : "day"); onSelect(today); }}>
          {monthOnly ? "This month" : "Today"}
        </button>
        {clearable && <button type="button" disabled={!value} className="rounded-lg px-2 py-2 text-muted hover:bg-surface-2 disabled:opacity-40" onClick={() => onSelect("")}>Clear</button>}
      </div>
    </div>
  </dialog>;
}
