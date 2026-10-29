// The one API client for both apps (browser only). Attaches the access token,
// refreshes it when it's about to expire or the API answers 401 — single-flight,
// so concurrent requests share one refresh — retries once, and signs the user
// out if the refresh is refused. Errors are thrown as ApiError with a
// humanised, user-safe `.message`.
import { ApiError, OFFLINE, toApiError } from "./errors";
import { clearSession, getSession, setTokens, type TokenPair } from "./session";

export { ApiError, humanizeError } from "./errors";

export const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

type Body = FormData | Record<string, unknown> | unknown[];
interface Init {
  method?: "GET" | "POST" | "DELETE";
  body?: Body;
}

let refreshing: Promise<boolean> | null = null;

async function doRefresh(staleToken: string): Promise<boolean> {
  // Another tab (or call) may have rotated the pair while we waited for the
  // lock — reusing the old token would look like a replay and end the session.
  const current = getSession()?.refreshToken;
  if (!current) return false;
  if (current !== staleToken) return true;
  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: current }),
    });
    if (!res.ok) {
      // 401 = session ended (expired, revoked, or replay detected).
      if (res.status === 401 && getSession()?.refreshToken === current) clearSession();
      return false;
    }
    setTokens((await res.json()) as TokenPair);
    return true;
  } catch {
    return false; // offline: keep the session, the request will report it
  }
}

/**
 * Rotate the token pair once, however many callers ask at the same moment:
 * single-flight within this page, and a Web Lock across tabs.
 */
function refreshSession(): Promise<boolean> {
  const stale = getSession()?.refreshToken;
  if (!stale) return Promise.resolve(false);
  if (!refreshing) {
    const run: Promise<boolean> =
      "locks" in navigator
        ? Promise.resolve(navigator.locks.request("luxe-auth-refresh", () => doRefresh(stale))).then(Boolean)
        : doRefresh(stale);
    refreshing = run.finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

async function send(path: string, init: Init, token: string | undefined): Promise<Response> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let body: BodyInit | undefined;
  if (init.body instanceof FormData) body = init.body;
  else if (init.body !== undefined) {
    body = JSON.stringify(init.body);
    headers["Content-Type"] = "application/json";
  }
  return fetch(`${API_URL}${path}`, { method: init.method ?? (body ? "POST" : "GET"), headers, body });
}

export async function api<T>(path: string, init: Init = {}): Promise<T> {
  // Refresh up front when the access token is (nearly) expired: saves a 401 round trip.
  const s = getSession();
  if (s && s.exp * 1000 < Date.now() + 30_000) await refreshSession();

  let res: Response;
  try {
    res = await send(path, init, getSession()?.accessToken);
    if (res.status === 401 && getSession() && (await refreshSession())) {
      res = await send(path, init, getSession()?.accessToken);
    }
  } catch {
    throw new ApiError(OFFLINE, 0, null);
  }

  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) throw toApiError(res.status, data);
  return data as T;
}

/** Sign out: revoke the session server-side (best effort), then forget it locally. */
export async function signOut(): Promise<void> {
  const s = getSession();
  if (s) {
    await send("/auth/logout", { body: { refreshToken: s.refreshToken } }, s.accessToken).catch(() => undefined);
  }
  clearSession();
}
