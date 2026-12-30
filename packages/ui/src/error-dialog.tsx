// The one place a failed action is shown to a user, in both apps: a native
// modal <dialog> (focus trapped, Escape closes), never window.alert or the
// console. Any file calls showError(); <ErrorDialog /> is mounted once per app.
// Field-level validation stays next to its field; this is for everything else.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { humanizeError } from "./errors";

interface ErrorState {
  title: string;
  message: string;
}

let current: ErrorState | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Show an error. `err` may be an ApiError, any thrown value, or a ready sentence. */
export function showError(err: unknown, opts: { title?: string; fallback?: string } = {}) {
  const message = typeof err === "string" ? err : humanizeError(err, opts.fallback);
  current = { title: opts.title ?? "That didn't work", message };
  emit();
}

function dismiss() {
  current = null;
  emit();
}

export function ErrorDialog() {
  const state = useSyncExternalStore(subscribe, () => current, () => null);
  const ref = useRef<HTMLDialogElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (state && !el.open) {
      el.showModal();
      okRef.current?.focus();
    }
    if (!state && el.open) el.close();
  }, [state]);

  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="error-dialog-title"
      aria-describedby="error-dialog-desc"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss(); // scrim click
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-0 text-ink shadow-xl backdrop:bg-ink/40"
    >
      {state ? (
        <div className="p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span aria-hidden="true" className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-berry/10 text-berry">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 8v4M12 16h.01" />
              </svg>
            </span>
            <div className="min-w-0">
              <h2 id="error-dialog-title" className="font-sans text-lg font-semibold tracking-tight">
                {state.title}
              </h2>
              <p id="error-dialog-desc" className="mt-1.5 text-sm leading-relaxed text-muted">
                {state.message}
              </p>
            </div>
          </div>
          <div className="mt-6 flex justify-end">
            <button
              ref={okRef}
              type="button"
              onClick={dismiss}
              className="inline-flex min-h-11 min-w-24 items-center justify-center rounded-full bg-ink px-6 text-sm font-medium text-cream transition-colors hover:bg-primary"
            >
              OK
            </button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
