import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cx } from "../../lib";

/**
 * Button + panel. Closes on outside press and Escape (focus returns to the
 * trigger). Below `sm` the panel is a sheet pinned to the bottom of the screen,
 * so it can never run off the edge or hide under the keyboard-less thumb zone.
 */
export function Popover({
  label,
  triggerClassName,
  align = "left",
  panelLabel,
  children,
}: {
  label: ReactNode;
  triggerClassName: string;
  align?: "left" | "right";
  panelLabel: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className={triggerClassName}
      >
        {label}
      </button>
      {open ? (
        <div
          id={panelId}
          role="group"
          aria-label={panelLabel}
          className={cx(
            "pop-in fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-1000 max-h-[70dvh] overflow-y-auto rounded-xl border border-line bg-white p-1.5 shadow-lift",
            "sm:absolute sm:inset-x-auto sm:top-full sm:bottom-auto sm:mt-2 sm:w-64 sm:max-h-80",
            align === "right" ? "sm:right-0" : "sm:left-0",
          )}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

/** A checkbox row inside a Popover. */
export function CheckRow({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2.5 text-sm hover:bg-cream sm:min-h-9">
      <input type="checkbox" checked={checked} onChange={onChange} className="size-4 shrink-0 accent-primary" />
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </label>
  );
}
