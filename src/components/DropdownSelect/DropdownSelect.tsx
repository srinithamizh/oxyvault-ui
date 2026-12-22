import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { FiCheck, FiChevronDown } from "react-icons/fi";

export interface DropdownSelectOption {
  labelClassName?: string;
  value: string;
  label: string;
}

interface DropdownPosition {
  top: number;
  left: number;
  width: number;
  openAbove: boolean;
  maxHeight: number;
}

interface DropdownSelectProps {
  label: string;
  value: string;
  options: DropdownSelectOption[];
  placeholder: string;
  required?: boolean;
  onChange: (value: string) => void;
}

export default function DropdownSelect({
  label,
  value,
  options,
  placeholder,
  required = false,
  onChange,
}: DropdownSelectProps) {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<DropdownPosition | null>(null);

  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const viewport = window.visualViewport;
    const top = viewport?.offsetTop ?? 0;
    const left = viewport?.offsetLeft ?? 0;
    const height = viewport?.height ?? window.innerHeight;
    const width = viewport?.width ?? window.innerWidth;
    const above = rect.top - top - 12;
    const below = top + height - rect.bottom - 12;
    const openAbove = below < Math.min((options.length + 1) * 40 + 10, 240) && above > below;
    const menuWidth = Math.min(rect.width, width - 16);
    setPosition({
      top: openAbove ? rect.top - 4 : rect.bottom + 4,
      left: Math.max(left + 8, Math.min(rect.left, left + width - menuWidth - 8)),
      width: menuWidth,
      maxHeight: Math.max(0, Math.min(240, openAbove ? above : below)),
      openAbove,
    });
  }, [options.length]);

  useEffect(() => {
    if (!open) return;

    updatePosition();
    const dismiss = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const reposition = (event: Event) => {
      if (event.target !== menuRef.current) updatePosition();
    };
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", updatePosition);
    viewport?.addEventListener("scroll", updatePosition);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      viewport?.removeEventListener("resize", updatePosition);
      viewport?.removeEventListener("scroll", updatePosition);
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, updatePosition]);

  const focusOption = (index: number) => {
    const optionElements = menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]');
    optionElements?.[Math.max(0, Math.min(index, optionElements.length - 1))]?.focus();
  };

  const openMenu = () => {
    updatePosition();
    setOpen(true);
    requestAnimationFrame(() => focusOption(options.findIndex(option => option.value === value) + 1));
  };

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Tab") {
      // Resume the form's tab order from the trigger, outside the portaled menu.
      triggerRef.current?.focus();
      setOpen(false);
      return;
    }
    const optionElements = menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]');
    if (!optionElements?.length) return;
    const currentIndex = Array.from(optionElements).indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      focusOption((currentIndex + delta + optionElements.length) % optionElements.length);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusOption(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusOption(optionElements.length - 1);
    }
  };

  const selectedOption = options.find((option) => option.value === value);
  const allOptions = [{ value: "", label: placeholder }, ...options];

  return (
    <div className="flex min-w-0 flex-col gap-2 text-xs font-semibold text-muted">
      <span id={`${id}-label`}>{label}</span>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-labelledby={`${id}-label`}
        aria-controls={`${id}-listbox`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-required={required}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) openMenu();
          }
        }}
        className="flex w-full min-w-0 items-center justify-between gap-3 rounded-[9px] border border-border bg-surface px-3 py-3 text-left text-sm font-normal text-fg outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent"
      >
        <span className={"truncate " + (value ? selectedOption?.labelClassName ?? "" : "text-muted")}>{selectedOption?.label ?? placeholder}</span>
        <FiChevronDown
          aria-hidden="true"
          className={`shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`}
          size={16}
        />
      </button>
      {open && position && createPortal(
        <div
          ref={menuRef}
          id={`${id}-listbox`}
          role="listbox"
          aria-labelledby={`${id}-label`}
          onKeyDown={handleMenuKeyDown}
          className={`fixed z-[250] overscroll-contain overflow-y-auto rounded-lg border border-border bg-surface p-1 shadow-card ${
            position.openAbove ? "-translate-y-full" : ""
          }`}
          style={{ top: position.top, left: position.left, width: position.width, maxHeight: position.maxHeight }}
        >
          {allOptions.map((option) => (
            <button
              key={option.value || "placeholder"}
              type="button"
              role="option"
              aria-selected={value === option.value}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
                triggerRef.current?.focus();
              }}
              className={`flex w-full items-center justify-between gap-3 rounded-md px-3 py-2.5 text-left text-sm transition-colors ${
                value === option.value
                  ? "bg-accent-soft font-semibold text-accent-dark"
                  : "text-fg hover:bg-surface-2"
              }`}
            >
              <span className={"min-w-0 [overflow-wrap:anywhere] " + (option.labelClassName ?? "")}>{option.label}</span>
              {value === option.value && <FiCheck aria-hidden="true" size={15} />}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}
