import { useId, type ReactNode } from "react";
import { cx } from "../../lib";

/** One control style for every input, select and textarea (16px text on phones so iOS never zooms). */
export const inputClass =
  "w-full min-w-0 rounded-lg border border-line bg-white text-base text-ink outline-none transition-colors placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/20 aria-[invalid=true]:border-berry md:text-sm";
export const controlClass = cx(inputClass, "h-11 px-3.5");
export const textareaClass = cx(inputClass, "px-3.5 py-2.5 leading-relaxed");

interface ControlProps {
  id: string;
  "aria-describedby": string;
  "aria-invalid": true | undefined;
  required: boolean | undefined;
}

/**
 * Label (+ red * when required) → control → error OR hint, in a slot whose
 * height is reserved so an error appearing never shifts the fields below.
 * The render prop hands the control its id/aria wiring so no caller can forget it.
 */
export function Field({
  label,
  required,
  error,
  hint,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  className?: string;
  children: (props: ControlProps) => ReactNode;
}) {
  const id = useId();
  const msgId = `${id}-msg`;
  return (
    <div className={cx("min-w-0 pb-2", className)}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-ink">
        {label}
        {required ? (
          <span className="ml-0.5 text-berry" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children({ id, "aria-describedby": msgId, "aria-invalid": error ? true : undefined, required })}
      <p id={msgId} role={error ? "alert" : undefined} className={cx("mt-1 min-h-5 text-xs leading-5", error ? "text-berry" : "text-muted")}>
        {error ?? hint}
      </p>
    </div>
  );
}

export function Checkbox({ name, label, hint, defaultChecked }: { name: string; label: string; hint: string; defaultChecked: boolean }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-line bg-white p-3">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 size-5 shrink-0 accent-primary" />
      <span className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted">{hint}</span>
      </span>
    </label>
  );
}
