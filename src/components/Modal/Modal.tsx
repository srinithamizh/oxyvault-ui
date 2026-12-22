import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { FiX } from "react-icons/fi";
import "./Modal.css";
import IconButton from "@/components/IconButton/IconButton";

export interface ModalProps {
  placement?: "center" | "quick";
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
}

export default function Modal({ placement, title, description, onClose, children }: ModalProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const descriptionId = useId();
  const backdropRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  // The software keyboard can shrink and pan the visual viewport without changing 100dvh.
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    const backdrop = backdropRef.current;
    if (!viewport || !backdrop) return;
    const fitViewport = () => {
      backdrop.style.top = viewport.offsetTop + "px";
      backdrop.style.height = viewport.height + "px";
    };
    fitViewport();
    viewport.addEventListener("resize", fitViewport);
    viewport.addEventListener("scroll", fitViewport);
    return () => {
      viewport.removeEventListener("resize", fitViewport);
      viewport.removeEventListener("scroll", fitViewport);
    };
  }, []);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = dialogRef.current;
    panel?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (!panel || event.defaultPrevented || !panel.contains(document.activeElement)) return;
      if (event.key === "Escape") onCloseRef.current();
      if (event.key !== "Tab" || panel.querySelector("dialog[open]")) return;
      const controls = Array.from(panel.querySelectorAll<HTMLElement>(
        'button:enabled, input:enabled:not([type="hidden"]), textarea:enabled, select:enabled, a[href], [tabindex="0"]',
      )).filter(el => el.tabIndex >= 0 && !el.closest("[hidden]") && el.getClientRects().length);
      const first = controls[0];
      const last = controls.at(-1);
      if (!first || !last) return;
      const focused = document.activeElement;
      if (event.shiftKey ? focused === first || focused === panel : focused === last) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus?.();
    };
  }, []);

  return createPortal(
    <div
      ref={backdropRef}
      data-testid="modal-backdrop"
      data-placement={placement}
      className="modal-backdrop fixed inset-x-0 top-0 z-[100] flex items-center justify-center bg-[rgba(6,15,12,0.58)] backdrop-blur-[4px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className="modal-panel max-h-full w-full min-w-0 max-w-[550px] overflow-y-auto overscroll-contain rounded-[17px] bg-surface shadow-[0_25px_70px_rgba(0,0,0,0.25)] outline-none"
      >
        <div className="mb-5 flex shrink-0 justify-between gap-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-[19px]">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="mt-[5px] text-[10px] text-muted">
                {description}
              </p>
            )}
          </div>
          <IconButton icon={FiX} label={t("common.close")} onClick={onClose} />
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
