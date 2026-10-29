// Client-side auth token store. The API issues a signed JWT; we keep it in
// localStorage ("remember me") or sessionStorage (this tab only) and send it as
// a bearer header. Read via useSyncExternalStore so SSR renders signed-out and
// the client hydrates without a mismatch.
//
// Security note: a token in web storage is readable by any script on the page,
// so XSS = account takeover. The CSP in workers/app.ts is the main mitigation;
// tokens are also revocable server-side (logout / "sign out other devices").
import { useSyncExternalStore } from "react";

const KEY = "luxe.token";
const EVENT = "luxe:session";

export interface Session {
  token: string;
  role: "admin" | "customer";
  name?: string;
  sub: string;
  exp: number;
}

function read(): string | null {
  try {
    return localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function decode(token: string): Session | null {
  try {
    const part = token.split(".")[1] ?? "";
    const json = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
    if (typeof json.exp !== "number" || json.exp * 1000 < Date.now()) return null;
    return { token, role: json.role, name: json.name, sub: String(json.sub), exp: json.exp };
  } catch {
    return null;
  }
}

let cachedToken: string | null = null;
let cachedSession: Session | null = null;

export function getSession(): Session | null {
  const token = read();
  if (token !== cachedToken) {
    cachedToken = token;
    cachedSession = token ? decode(token) : null;
  }
  return cachedSession;
}

export function setToken(token: string, remember = true): void {
  try {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(KEY);
    (remember ? localStorage : sessionStorage).setItem(KEY, token);
  } catch {
    /* storage blocked — session lasts for this page only */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function clearToken(): void {
  try {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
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
