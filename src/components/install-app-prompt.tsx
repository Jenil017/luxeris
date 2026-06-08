"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { XIcon } from "./icons";

// A single, dismissible "Install app" card. Mounted only on /login, so it never
// appears as a repetitive button elsewhere. It auto-hides when the app is already
// installed or was recently dismissed, and adapts to platform:
//   • Chromium (Android/desktop) — a real install button via `beforeinstallprompt`
//   • iOS Safari — manual "Add to Home Screen" instructions (no install API there)

const DISMISS_KEY = "luxeris:install-dismissed";
const DISMISS_DAYS = 14;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// A store that never emits — paired with snapshots below to flip to `true` only
// after the client has mounted (mirrors the app's cart `hydrated` pattern).
const subscribeNever = () => () => {};

function recentlyDismissed(): boolean {
  try {
    const ts = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return ts > 0 && Date.now() - ts < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

export default function InstallAppPrompt() {
  // false during SSR / first paint, true once mounted on the client — avoids any
  // hydration mismatch while keeping all the browser-only checks below client-only.
  const mounted = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );

  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault(); // stop Chrome's default mini-infobar
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setInstalled(true);

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  function dismiss() {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* private mode — fine, it just won't persist */
    }
    setDismissed(true);
  }

  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice; // accepted or dismissed — we close either way
    setDeferred(null);
    dismiss();
  }

  if (!mounted || installed || dismissed) return null;

  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as { standalone?: boolean }).standalone === true;
  if (standalone || recentlyDismissed()) return null;

  const ua = window.navigator.userAgent.toLowerCase();
  const isIOS =
    /iphone|ipad|ipod/.test(ua) && !(window as { MSStream?: unknown }).MSStream;

  // Nothing to offer: not iOS, and Chrome hasn't signalled installability yet.
  if (!isIOS && !deferred) return null;

  return (
    <div
      role="dialog"
      aria-label="Install the Luxeris app"
      className="animate-fade-up fixed bottom-24 left-4 right-4 z-40 rounded-card border border-line bg-cream p-4 shadow-lift sm:bottom-5 sm:left-5 sm:right-auto sm:w-80"
      style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="absolute right-3 top-3 text-muted transition-colors hover:text-ink"
      >
        <XIcon size={18} />
      </button>

      <div className="flex items-start gap-3 pr-6">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary font-display text-xl text-cream">
          L
        </span>
        <div>
          <p className="text-sm font-semibold text-ink">Install the Luxeris app</p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            {isIOS
              ? "Faster checkout & order tracking. Tap the Share icon, then “Add to Home Screen”."
              : "Add Luxeris to your home screen for faster shopping and order tracking."}
          </p>
        </div>
      </div>

      {!isIOS ? (
        <button
          type="button"
          onClick={install}
          className="mt-3 w-full rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
        >
          Install app
        </button>
      ) : null}
    </div>
  );
}
