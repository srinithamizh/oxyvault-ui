export const pad = (n: number) => String(n).padStart(2, "0");
export const dateKey = (date: Date) => [String(date.getFullYear()).padStart(4, "0"), pad(date.getMonth() + 1), pad(date.getDate())].join("-");
export const dateTrigger = "flex w-full min-w-0 items-center justify-between gap-2 rounded-[9px] border bg-surface px-3 py-3 text-left text-sm hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent aria-expanded:border-accent";
