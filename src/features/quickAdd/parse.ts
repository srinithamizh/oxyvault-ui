import type { CategoryType, PaymentMethod, TransactionCategory } from "@/types/transactionOptions";
import type { Source } from "@/types/source";

export interface Draft {
  type: CategoryType;
  description: string;
  amount: string;
  sourceId: string;
  categoryId: string;
  paymentId: string;
}

// Match whole words. Names come from user settings and are never interpreted as regular expressions.
const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)?.join(" ") ?? "";
const hints = new Map(Object.entries({
  food: ["breakfast", "lunch", "dinner", "coffee", "tea", "restaurant", "snacks"],
  fuel: ["petrol", "diesel", "gasoline"],
  groceries: ["grocery", "supermarket"],
  transport: ["auto", "taxi", "cab", "bus", "uber"],
  electricity: ["power bill", "electric bill"],
  internet: ["broadband", "wifi"],
  salary: ["paycheck", "payroll", "wages"],
}));

function unique<T>(matches: T[]) {
  return matches.length === 1 ? matches[0] : undefined;
}

export function parseMessage(message: string, sources: Source[], methods: PaymentMethod[],
  categories: TransactionCategory[], aliases: ReadonlyMap<string, string> = new Map()): Draft {
  const text = message.normalize("NFKC").trim();
  const numbers = [...text.matchAll(/\d+(?:[.,]\d+)*/g)];
  const token = unique(numbers);
  const raw = token?.[0] ?? "";
  const value = raw.replaceAll(",", "");
  // Do not silently reinterpret ranges, malformed grouping, or more than one amount.
  const prefix = text.slice(0, token?.index).replace(/(?:₹|rs\.?|inr)\s*$/i, "").trimEnd();
  const suffix = token ? text.slice(token.index + raw.length) : "";
  const valid = /^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(raw)
    && !/[.−-]$/.test(prefix)
    && !/^(?!rs\b|inr\b)(?:[a-z]|\s*%)/i.test(suffix)
    && !/\b(?:k|lakh|lac|crore|thousand|million)\b/i.test(suffix)
    && Number(value) > 0 && Number(value) < 1e13;
  const amount = valid ? value : "";
  const phrase = " " + words(text) + " ";
  const has = (name: string) => !!words(name) && phrase.includes(" " + words(name) + " ");
  const named = <T extends { name: string }>(list: T[]) => {
    const matches = list.filter(v => has(v.name));
    return unique(matches.filter(v => !matches.some(other =>
      words(other.name) !== words(v.name) && (" " + words(other.name) + " ").includes(" " + words(v.name) + " "))));
  };
  const accounts = sources.filter(s => s.type !== "loan");
  const explicit = named(accounts);
  // A bank and its cards often share an issuer. Prefer the bank for a bare
  // issuer name, but never choose between multiple matching bank accounts.
  const issuer = (s: Source) => words(s.name).split(" ")[0];
  const matches = accounts.filter(s => {
    const first = issuer(s);
    return first.length >= 3 && !["bank", "card"].includes(first) && has(first);
  });
  const shortName = unique([...new Set(matches.map(issuer))]);
  const banks = matches.filter(s => s.type === "bank");
  const short = has("card") ? unique(matches.filter(s => s.type === "card"))
    : unique(banks.length ? banks : matches);
  const fullNameMatched = accounts.some(s => has(s.name));
  const candidate = fullNameMatched ? explicit : shortName ? short : undefined;
  const available = methods.filter(m => !candidate ||
    !(" " + words(candidate.name) + " ").includes(" " + words(m.name) + " "));
  const conflict = candidate?.type === "cash" && available.some(m => has(m.name));
  const source = conflict ? undefined : candidate;
  const method = conflict || source?.type === "cash" ? undefined : named(available);
  const incoming = /\b(income|received|earned|credited|salary|refund|payroll|paycheck|wages)\b/i.test(text);
  const outgoing = /\b(expense|spent|paid|bought|debited|purchased|sent)\b/i.test(text);
  const matchesAlias = (c: TransactionCategory) => [...aliases].some(([key, id]) => id === c.id && has(key));
  const direct = unique(categories.filter(matchesAlias)) ?? named(categories);
  const type = outgoing ? "expense" : incoming ? "income" : direct?.type ?? "expense";
  const eligible = categories.filter(c => c.type === type);
  const mapped = unique(eligible.filter(matchesAlias));
  const category = mapped ?? named(eligible) ?? unique(eligible.filter(c => hints.get(words(c.name))?.some(has)));

  const remove = [source?.name, method?.name].filter((name): name is string => !!name).map(words);
  if (!fullNameMatched && shortName) remove.push(shortName);
  const tokens = (amount ? text.replace(raw, " ") : text).replace(/₹/g, " ").split(/\s+/);
  const kept: string[] = [];
  for (let i = 0; i < tokens.length;) {
    const match = remove.find(name => name && words(tokens.slice(i, i + name.split(" ").length).join(" ")) === name);
    if (match) i += match.split(" ").length;
    else kept.push(tokens[i++]);
  }
  const description = kept.join(" ").replace(/\b(?:inr|rs|rupees?|using|via)\b\.?/gi, " ")
    .replace(/\s+/g, " ").trim()
    .replace(/^(?:(?:i|expense|income|spent|paid|received|earned|bought|purchased|credited|debited|sent|for|on)\b[ :.-]*)+/i, "")
    .replace(/\s+(?:with|by|from|in|through|at|to)$/i, "").trim();
  const label = description || category?.name || "";
  return {
    type, amount, description: label.charAt(0).toUpperCase() + label.slice(1),
    sourceId: source?.id ?? "", paymentId: method?.id ?? "", categoryId: category?.id ?? "",
  };
}
