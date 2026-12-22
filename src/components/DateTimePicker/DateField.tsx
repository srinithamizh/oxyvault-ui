import { useId, useState } from "react";
import { FiCalendar } from "react-icons/fi";
import Calendar from "./Calendar";
import { dateTrigger } from "./dateUtils";

interface Props {
  label: string;
  type: "date" | "month";
  name?: string;
  value?: string;
  defaultValue?: string;
  min?: string;
  max?: string;
  required?: boolean;
  error?: string;
  onChange?: (value: string) => void;
}

export default function DateField({ label, type, name, value, defaultValue, min, max, required, error, onChange }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [local, setLocal] = useState(defaultValue ?? "");
  const [validation, setValidation] = useState("");
  const selected = value ?? local;
  const monthOnly = type === "month";
  const display = selected && new Date(selected + (monthOnly ? "-01" : "") + "T12:00:00")
    .toLocaleDateString("en-GB", { day: monthOnly ? undefined : "numeric", month: monthOnly ? "long" : "short", year: "numeric" });
  const message = error || validation;

  function select(next: string) {
    setLocal(next);
    setValidation("");
    onChange?.(next);
    setOpen(false);
  }

  return <div className="flex min-w-0 flex-col gap-2">
    <label htmlFor={id} className="text-xs font-semibold text-muted" onClick={e => { e.preventDefault(); setOpen(true); }}>{label}</label>
    {/* Keep browser constraints and named form data, including optional empty fields. */}
    <input id={id} type={type} name={name} min={min} max={max} required={required} value={selected}
      tabIndex={-1} className="sr-only" onChange={e => select(e.target.value)}
      onInvalid={e => { e.preventDefault(); setValidation(e.currentTarget.validationMessage); }} />
    <button type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={label + ", " + (display || "Choose date")}
      aria-invalid={!!message} aria-describedby={message ? id + "-error" : undefined}
      className={dateTrigger + (message ? " border-danger" : " border-border")}
      onClick={() => setOpen(true)}>
      <span className={selected ? "text-fg" : "text-muted"}>{display || (monthOnly ? "Select month" : "Select date")}</span>
      <FiCalendar aria-hidden className="shrink-0 text-muted" size={16} />
    </button>
    {message && <p id={id + "-error"} className="text-xs text-danger" role="alert">{message}</p>}
    {open && <Calendar label={label} value={selected} min={min} max={max} monthOnly={monthOnly}
      clearable={!required} onSelect={select} close={() => setOpen(false)} />}
  </div>;
}
