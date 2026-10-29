// Client-side auth store: a short-lived access JWT + a rotating refresh token,
// kept in localStorage ("remember me") or sessionStorage (this tab only), and
// sent as a bearer header — no cookies. Read through useSyncExternalStore so SSR
// renders signed-out and the client hydrates without a mismatch.
//
// Security trade-off (accepted, see docs/DECISIONS.md): web storage is readable
// by any script on the page, so XSS = account takeover. Mitigations: 15-minute
// access tokens, refresh rotation with replay → whole-session revocation, a
// strict CSP, no third-party scripts in the app shell.
import { useSyncExternalStore } from "react";

const KEY = "luxe.auth";
const EVENT = "luxe:session";

export interface Session {
  accessToken: string;
  refreshToken: string;
  role: "admin" | "customer";
  name?: string;
  sub: string;
  /** Access-token expiry, epoch seconds. The session outlives it via refresh. */
  exp: number;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

function decode(pair: TokenPair): Session | null {
  try {
    const part = pair.accessToken.split(".")[1] ?? "";
    const json = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
    if (json.role !== "admin" && json.role !== "customer") return null;
    return { ...pair, role: json.role, name: json.name, sub: String(json.sub), exp: Number(json.exp) };
  } catch {
    return null;
  }
}

function storage(): { local: Storage; tab: Storage } | null {
  try {
    return { local: localStorage, tab: sessionStorage };
  } catch {
    return null; // SSR or storage blocked
  }
}

let cachedRaw: string | null = null;
let cachedSession: Session | null = null;

export function getSession(): Session | null {
  const s = storage();
  const raw = s ? (s.local.getItem(KEY) ?? s.tab.getItem(KEY)) : null;
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      cachedSession = raw ? decode(JSON.parse(raw) as TokenPair) : null;
    } catch {
      cachedSession = null;
    }
  }
  return cachedSession;
}

/** Whether the stored pair is persisted across browser restarts. */
function isRemembered(): boolean {
  return !!storage()?.local.getItem(KEY);
}

export function setTokens(pair: TokenPair, remember = isRemembered() || !getSession()): void {
  const s = storage();
  if (s) {
    // Overwrite in place and only clear the OTHER store: removing the key first
    // fires a "signed out" storage event in other tabs mid-refresh (it once
    // bounced a second tab to /login while the first was rotating the pair).
    const [target, other] = remember ? [s.local, s.tab] : [s.tab, s.local];
    other.removeItem(KEY);
    target.setItem(KEY, JSON.stringify(pair));
  }
  window.dispatchEvent(new Event(EVENT));
}

export function clearSession(): void {
  const s = storage();
  s?.local.removeItem(KEY);
  s?.tab.removeItem(KEY);
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb); // other tabs
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

/**
 * Current session, or `undefined` during SSR/hydration (unknown yet) and
 * `null` once known to be signed out. Guards should wait for `!== undefined`.
 */
export function useSession(): Session | null | undefined {
  return useSyncExternalStore(subscribe, getSession, () => undefined);
}
