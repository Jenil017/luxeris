// Column visibility per table, persisted per browser (not in the URL: a shared
// link opens on the recipient's own columns). Stores HIDDEN keys, so a column
// added later shows up by default.
import { useState } from "react";
import type { Column } from "./data-table";
import { ColumnsIcon } from "./icons";
import { CheckRow, Popover } from "./popover";
import { buttonClass } from "./button";

function read(key: string): string[] | null {
  try {
    const raw = localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : null;
  } catch {
    return null;
  }
}

export function useColumnPicker<T>(storageKey: string, columns: Column<T>[]) {
  const [hidden, setHidden] = useState<string[]>(
    () => read(storageKey) ?? columns.filter((c) => c.defaultHidden).map((c) => c.key),
  );

  function toggle(key: string) {
    const next = hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key];
    setHidden(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      /* storage blocked: the choice lasts for this visit only */
    }
  }

  return {
    visible: columns.filter((c) => c.pinned || !hidden.includes(c.key)),
    available: columns.filter((c) => !c.pinned),
    hidden,
    toggle,
  };
}

export function ColumnPicker<T>({ picker }: { picker: ReturnType<typeof useColumnPicker<T>> }) {
  const shown = picker.available.filter((c) => !picker.hidden.includes(c.key)).length;
  return (
    <div className="ml-auto md:order-last">
      <Popover
        align="right"
        panelLabel="Visible columns"
        triggerClassName={buttonClass("secondary", "sm")}
        label={
          <>
            <ColumnsIcon />
            <span className="max-sm:sr-only">Columns</span>
            <span className="text-xs text-muted tabular-nums">
              {shown}/{picker.available.length}
            </span>
          </>
        }
      >
        <p className="px-2.5 pt-1.5 pb-1 text-xs text-muted">Shown in the table and on phone cards.</p>
        {picker.available.map((c) => (
          <CheckRow key={c.key} checked={!picker.hidden.includes(c.key)} onChange={() => picker.toggle(c.key)}>
            {c.header}
          </CheckRow>
        ))}
      </Popover>
    </div>
  );
}
