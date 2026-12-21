export function currentMonth(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const prefix = year + "-" + String(month + 1).padStart(2, "0") + "-";
  return { from: prefix + "01", to: prefix + new Date(year, month + 1, 0).getDate() };
}

export function dayBoundary(date: string, end: boolean) {
  const local = new Date(date + "T00:00:00");
  if (!end) return local.toISOString();
  // The API's upper bound is inclusive. Use the last microsecond before the next local day.
  local.setDate(local.getDate() + 1);
  return new Date(local.getTime() - 1).toISOString().replace(".999Z", ".999999Z");
}

export function localDay(value: string) {
  const date = new Date(value);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}
