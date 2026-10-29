// List toolbar: debounced search, every facet filter, active count + Clear all,
// and the column picker last. All state is in the URL (see use-list.ts).
import { useEffect, useState, type InputHTMLAttributes, type ReactNode } from "react";
import type { FilterDef, Filters } from "../../use-list";
import { cx } from "../../lib";
import { buttonClass } from "./button";
import { controlClass, inputClass } from "./field";
import { ChevronDownIcon, SearchIcon, SlidersIcon } from "./icons";
import { CheckRow, Popover } from "./popover";

const DEBOUNCE_MS = 350;
const filterControl = cx(controlClass, "md:h-9");

/** Local draft that commits to the URL after a pause; follows outside changes (e.g. Clear all). */
function DebouncedInput({
  value,
  onCommit,
  ...props
}: { value: string; onCommit: (v: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setDraft(value);
  }
  useEffect(() => {
    if (draft === value) return;
    const t = setTimeout(() => onCommit(draft.trim()), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [draft, value, onCommit]);
  return <input {...props} value={draft} onChange={(e) => setDraft(e.target.value)} />;
}

function MultiFilter({ def, filters }: { def: Extract<FilterDef, { kind: "multi" }>; filters: Filters }) {
  const chosen = filters.getList(def.key);
  const toggle = (v: string) => {
    const next = chosen.includes(v) ? chosen.filter((x) => x !== v) : [...chosen, v];
    filters.set({ [def.key]: next.join(",") || null });
  };
  const summary =
    chosen.length === 0 ? null : chosen.length === 1 ? def.options.find((o) => o.value === chosen[0])?.label : `${chosen.length} selected`;
  return (
    <Popover
      panelLabel={def.label}
      triggerClassName={cx(buttonClass("secondary", "sm"), "max-md:w-full max-md:justify-between", chosen.length > 0 && "border-primary/50 bg-primary/5")}
      label={
        <>
          <span>
            {def.label}
            {summary ? <span className="font-normal text-primary-dark">: {summary}</span> : null}
          </span>
          <ChevronDownIcon size={16} />
        </>
      }
    >
      {def.options.map((o) => (
        <CheckRow key={o.value} checked={chosen.includes(o.value)} onChange={() => toggle(o.value)}>
          {o.label}
        </CheckRow>
      ))}
      {chosen.length ? (
        <button
          type="button"
          onClick={() => filters.set({ [def.key]: null })}
          className="mt-1 flex min-h-11 w-full items-center rounded-lg px-2.5 text-sm text-primary hover:bg-cream sm:min-h-9"
        >
          Clear {def.label.toLowerCase()}
        </button>
      ) : null}
    </Popover>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-1.5 max-md:w-full">
      <span className="shrink-0 text-xs font-medium text-muted max-md:w-14">{label}</span>
      {children}
    </div>
  );
}

function FilterControl({ def, filters }: { def: FilterDef; filters: Filters }) {
  switch (def.kind) {
    case "multi":
      return <MultiFilter def={def} filters={filters} />;
    case "select":
      return (
        <select
          aria-label={def.label}
          value={filters.get(def.key)}
          onChange={(e) => filters.set({ [def.key]: e.target.value || null })}
          className={cx(filterControl, "pr-8 md:w-auto", filters.get(def.key) && "border-primary/50 bg-primary/5")}
        >
          <option value="">{def.anyLabel}</option>
          {def.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    case "date":
      return (
        <Group label={def.label}>
          <input
            type="date"
            aria-label={`${def.label} from`}
            value={filters.get(def.from)}
            max={filters.get(def.to) || undefined}
            onChange={(e) => filters.set({ [def.from]: e.target.value || null })}
            className={cx(inputClass, "h-11 px-2 md:h-9 md:w-[9.5rem] md:px-3")}
          />
          <span className="text-muted" aria-hidden="true">
            –
          </span>
          <input
            type="date"
            aria-label={`${def.label} to`}
            value={filters.get(def.to)}
            min={filters.get(def.from) || undefined}
            onChange={(e) => filters.set({ [def.to]: e.target.value || null })}
            className={cx(inputClass, "h-11 px-2 md:h-9 md:w-[9.5rem] md:px-3")}
          />
        </Group>
      );
    case "amount":
      return (
        <Group label={`${def.label} ₹`}>
          <DebouncedInput
            type="number"
            inputMode="numeric"
            min={0}
            aria-label={`Minimum ${def.label.toLowerCase()} in rupees`}
            placeholder="e.g. 500"
            value={filters.get(def.min)}
            onCommit={(v) => filters.set({ [def.min]: v || null })}
            className={cx(filterControl, "md:w-28")}
          />
          <span className="text-muted" aria-hidden="true">
            –
          </span>
          <DebouncedInput
            type="number"
            inputMode="numeric"
            min={0}
            aria-label={`Maximum ${def.label.toLowerCase()} in rupees`}
            placeholder="e.g. 5000"
            value={filters.get(def.max)}
            onCommit={(v) => filters.set({ [def.max]: v || null })}
            className={cx(filterControl, "md:w-28")}
          />
        </Group>
      );
  }
}

export function Toolbar({ filters, searchLabel, searchPlaceholder, picker }: { filters: Filters; searchLabel: string; searchPlaceholder: string; picker: ReactNode }) {
  const [open, setOpen] = useState(filters.count > 0);
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <label className="relative min-w-0 flex-1 basis-36 md:max-w-xs md:flex-none md:basis-auto">
        <span className="sr-only">{searchLabel}</span>
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">
          <SearchIcon size={16} />
        </span>
        <DebouncedInput
          type="search"
          placeholder={searchPlaceholder}
          value={filters.get("q")}
          onCommit={(v) => filters.set({ q: v || null })}
          className={cx(filterControl, "pl-9 md:w-72")}
        />
      </label>

      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cx(buttonClass("secondary", "sm"), "md:hidden")}
      >
        <SlidersIcon />
        Filters
        {filters.count ? (
          <span className="rounded-full bg-primary px-1.5 text-xs leading-5 text-cream tabular-nums">{filters.count}</span>
        ) : null}
      </button>

      {picker}

      <div className={cx(open ? "flex w-full flex-col gap-2" : "hidden", "md:contents")}>
        {filters.defs.map((def) => (
          <FilterControl key={def.kind === "date" ? def.from : def.kind === "amount" ? def.min : def.key} def={def} filters={filters} />
        ))}
      </div>

      {filters.isFiltered ? (
        <button
          type="button"
          onClick={filters.clear}
          className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-sm font-medium text-primary hover:bg-primary/5 md:min-h-9"
        >
          Clear all
          {filters.count ? <span className="ml-1 text-muted tabular-nums">({filters.count} active)</span> : null}
        </button>
      ) : null}
    </div>
  );
}
