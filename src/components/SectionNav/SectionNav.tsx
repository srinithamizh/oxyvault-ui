import type { IconType } from "react-icons";
import { NavLink } from "react-router";
import Card from "@/components/Card/Card";

interface SectionNavProps {
  label: string;
  wrapOnMobile?: boolean;
  sections: { path: string; label: string; icon: IconType; iconSize?: number }[];
}

export default function SectionNav({ label, sections, wrapOnMobile = false }: SectionNavProps) {
  return (
    <Card className="p-2">
      <nav aria-label={label} className={`flex flex-col max-[800px]:flex-row ${wrapOnMobile ? "max-[800px]:flex-wrap" : "max-[800px]:overflow-auto"}`}>
        {sections.map(({ label: itemLabel, path, icon: Icon, iconSize = 18 }) => (
          <NavLink
            key={path}
            to={path}
            className={({ isActive }) =>
              `flex items-center gap-2.5 whitespace-nowrap rounded-[9px] p-[11px] text-left text-[11px] ${
                isActive ? "bg-accent-soft font-bold text-accent-dark" : "text-muted hover:bg-surface-2 hover:text-fg"
              }`
            }
          >
            {/* stroke-current: some icon sets hard-code a black stroke, which disappears in dark mode. */}
            <Icon size={iconSize} aria-hidden="true" className="shrink-0 [&_*]:stroke-current" />
            {itemLabel}
          </NavLink>
        ))}
      </nav>
    </Card>
  );
}
