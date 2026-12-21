import type { ButtonHTMLAttributes } from "react";
import type { IconType } from "react-icons";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  icon?: IconType;
  mobileIconOnly?: boolean;
  badge?: number;
}

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[10px] px-[15px] py-2.5 text-[13px] font-[650] transition-transform hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-accent text-white shadow-[0_5px_15px_color-mix(in_srgb,var(--accent)_18%,transparent)]",
  secondary: "border border-border bg-surface text-fg",
  ghost: "bg-transparent text-accent-dark",
  danger: "bg-danger text-white",
};

export default function Button({
  variant = "primary",
  icon: Icon,
  mobileIconOnly = false,
  badge,
  className = "",
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  const compact = mobileIconOnly && Boolean(Icon);
  return (
    <button
      type={type}
      data-variant={variant}
      data-mobile-icon={compact || undefined}
      title={compact ? rest["aria-label"] ?? (typeof children === "string" ? children : undefined) : undefined}
      className={`${base} ${variants[variant]} ${compact ? "relative max-[800px]:size-11 max-[800px]:shrink-0 max-[800px]:p-0 max-[800px]:[&>svg]:size-5" : ""} ${className}`.trim()}
      {...rest}
    >
      {Icon && <Icon size={17} aria-hidden="true" />}
      <span className={compact ? "max-[800px]:sr-only" : undefined}>{children}</span>
      {badge != null && badge > 0 && (
        <span aria-hidden="true" className="rounded-full bg-accent-soft px-2 text-accent-dark max-[800px]:absolute max-[800px]:-right-1 max-[800px]:-top-1 max-[800px]:min-w-4 max-[800px]:px-1 max-[800px]:text-[10px] max-[800px]:leading-4">
          {badge}
        </span>
      )}
    </button>
  );
}
