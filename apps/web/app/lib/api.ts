// Typed fetch wrapper for the Hono API worker (browser only). Attaches the
// bearer token, parses JSON, and turns non-2xx responses into ApiError so
// callers can show `err.message` (always a safe, user-facing string).
import { clearToken, getSession } from "./session";

export const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(message);
  }
}

type Body = FormData | Record<string, unknown> | unknown[];

export async function api<T>(
  path: string,
  init: { method?: "GET" | "POST" | "DELETE"; body?: Body } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  const token = getSession()?.token;
  if (token) headers.Authorization = `Bearer ${token}`;

  let body: BodyInit | undefined;
  if (init.body instanceof FormData) body = init.body;
  else if (init.body !== undefined) {
    body = JSON.stringify(init.body);
    headers["Content-Type"] = "application/json";
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? (body ? "POST" : "GET"),
      headers,
      body,
    });
  } catch {
    throw new ApiError("Network error. Please check your connection and try again.", 0, null);
  }

  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    // A rejected token (expired / revoked) means we're signed out.
    if (res.status === 401 && token) clearToken();
    const msg =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : "Something went wrong. Please try again.";
    throw new ApiError(msg, res.status, data);
  }
  return data as T;
}
