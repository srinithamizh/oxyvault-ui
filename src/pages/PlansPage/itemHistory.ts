import type { Item } from "./PlansPage";

export function itemHistory(item: Item) {
  return [...item.entries, ...(item.adjustments ?? [])].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
}
