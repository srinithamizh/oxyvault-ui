import type { Source } from "@/types/source";
import type { PaymentMethod, TransactionCategory } from "@/types/transactionOptions";
import Papa from "papaparse";
import { header, ImportError } from "./spreadsheet";

const normalize = (value: string) => value.trim().replace(/\s+/gu, " ").toLowerCase();
const unsafe = /[<>\p{Cc}\p{Cf}]|^\s*[=+@-]/u;

export function csvTemplate(categories: TransactionCategory[]) {
  const sample = (type: TransactionCategory["type"], preferred: string) => {
    const choices = categories.filter(c => c.type === type);
    const safe = choices.filter(c => !unsafe.test(c.name) && normalize(c.name) &&
      choices.filter(other => normalize(other.name) === normalize(c.name)).length === 1);
    return (safe.find(c => normalize(c.name) === preferred) ?? safe[0])?.name ?? "";
  };
  return Papa.unparse([header,
    ["2025-01-01", "Income", "Example income", "25000.00", "Cash", sample("income", "salary"), "Cash"],
    ["2025-01-02", "Expense", "Example expense", "800.50", "Cash", sample("expense", "food"), "Cash"],
  ], { escapeFormulae: true });
}

interface CategoryMatch {
  key: string;
  label: string;
  choices: TransactionCategory[];
  selected: string;
}

export function prepareRows(fieldsByRow: string[][], sources: Source[], categories: TransactionCategory[],
  methods: PaymentMethod[], selections = new Map<string, string>()) {
  const matches = new Map<string, CategoryMatch>();
  const rows = fieldsByRow.map((fields, i) => {
    function fail(message: string): never {
      throw new ImportError("Row " + (i + 2) + " — " + message);
    }
    function match<T extends { name: string }>(list: T[], name: string, label: string) {
      const choices = list.filter(item => item.name.trim().toLowerCase() === name.toLowerCase());
      if (!name || choices.length !== 1) fail("Use a unique existing " + label + " name.");
      return choices[0];
    }
    if (fields.length !== 7 || fields.some(v => unsafe.test(v))) {
      fail("Use seven plain values without markup, formulas or control characters.");
    }
    const [day, kind, description, amount, account, categoryName, method] = fields.map(v => v.trim());
    const type = kind.toUpperCase();
    if (type !== "INCOME" && type !== "EXPENSE") fail("Choose Income or Expense.");
    const date = new Date(day + "T00:00:00");
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || !Number.isFinite(date.getTime()) ||
      date.getFullYear() < 1900 || date.getDate() !== Number(day.slice(-2)) || date.getTime() > Date.now()) {
      fail("Use a valid date in YYYY-MM-DD format, no later than today.");
    }
    if (!description || description.length > 500) fail("Provide a description of 1–500 characters.");
    if (!/^\d{1,17}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) fail("Enter a positive INR amount with up to two decimals.");
    const source = match(sources, account, "source");
    const categoryType = type.toLowerCase();
    const choices = categories.filter(c => c.type === categoryType);
    const key = type + ":" + normalize(categoryName);
    const exact = choices.filter(c => categoryName && normalize(c.name) === normalize(categoryName));
    let category = exact.length === 1 ? exact[0] : undefined;
    if (!category) {
      category = choices.find(c => c.id === selections.get(key));
      const reason = !categoryName ? "is blank" : exact.length ? "matches multiple categories" : "was not found";
      const label = "Row " + (i + 2) + " · " + categoryType + " category " +
        (categoryName ? "“" + categoryName + "” " : "") + reason + ".";
      if (!matches.has(key)) matches.set(key, { key, label, choices, selected: category?.id ?? "" });
    }
    const cash = source.type === "cash";
    if (cash && method && method.toLowerCase() !== "cash") fail("Use Cash for a cash source.");
    const payment = cash ? null : match(methods, method, "payment method");
    return {
      values: [day, type, description, amount, source.name, category?.name ?? categoryName, payment?.name ?? "Cash"],
      request: { date: date.toISOString(), type, description, amount, sourceId: source.id,
        categoryId: category?.id, paymentId: payment?.id ?? null },
    };
  });
  // Never return a partial batch while any category still needs a decision.
  return { rows: rows.every(row => row.request.categoryId) ? rows : [], matches: [...matches.values()] };
}
