// Module-level toasts: any file can call toast() without a provider.
import { useSyncExternalStore } from "react";
import { CheckIcon, XIcon } from "@lux/ui/icons";
import { AlertIcon } from "./icons";
import { cx } from "../../lib";

type Tone = "success" | "error";
interface Toast {
  id: number;
  text: string;
  tone: Tone;
}

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function dismiss(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function toast(text: string, tone: Tone = "success") {
  const id = nextId++;
  toasts = [...toasts.slice(-2), { id, text, tone }];
  emit();
  setTimeout(() => dismiss(id), tone === "error" ? 6000 : 4000);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function Toaster() {
  const list = useSyncExternalStore(subscribe, () => toasts, () => toasts);
  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[1400] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:items-end">
      {list.map((t) => (
        <div
          key={t.id}
          role={t.tone === "error" ? "alert" : "status"}
          className={cx(
            "toast-in pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border bg-white p-3 pl-3.5 text-sm shadow-soft",
            t.tone === "error" ? "border-berry/30" : "border-primary/30",
          )}
        >
          <span className={cx("mt-0.5", t.tone === "error" ? "text-berry" : "text-primary")}>
            {t.tone === "error" ? <AlertIcon size={18} /> : <CheckIcon size={18} />}
          </span>
          <p className="min-w-0 flex-1 py-0.5 text-ink">{t.text}</p>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            aria-label="Dismiss"
            className="-m-1.5 flex size-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-cream-dark hover:text-ink"
          >
            <XIcon size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
