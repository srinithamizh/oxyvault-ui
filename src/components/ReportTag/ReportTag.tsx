const colors = [
  "text-blue-700 dark:text-blue-300", "text-amber-800 dark:text-amber-300",
  "text-purple-700 dark:text-purple-300", "text-pink-700 dark:text-pink-300",
  "text-cyan-800 dark:text-cyan-300", "text-orange-800 dark:text-orange-300",
];

const familiarTags = new Map([["food", 0], ["electricity", 1], ["salary", 2],
  ["freelance", 3], ["internet", 4], ["fuel", 5]]);

function tagColor(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return colors[familiarTags.get(name.trim().toLowerCase()) ?? hash % colors.length];
}

export default function ReportTag({ name, className = "" }: { name: string; className?: string }) {
  return (
    <span className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${tagColor(name)} ${className}`}>
      {name}
    </span>
  );
}
