// The only thing a user ever sees for a failed request. The API already sends
// a readable `{ error }` sentence for every 4xx; this maps the rest (network,
// 5xx, rate limits) to sentences a non-technical user can act on.
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(message);
  }

  /** Per-field messages from a 400 `{ errors: { field: msg } }` response. */
  get fieldErrors(): Record<string, string> {
    const b = this.body;
    if (b && typeof b === "object" && "errors" in b && b.errors && typeof b.errors === "object") {
      return Object.fromEntries(
        Object.entries(b.errors).filter((e): e is [string, string] => typeof e[1] === "string"),
      );
    }
    return {};
  }
}

export const OFFLINE = "Couldn't reach the server. Check your connection and try again.";
const SERVER = "Something went wrong on our side. Please try again.";
const RATE_LIMITED = "Too many attempts. Please wait a minute and try again.";

export function humanizeError(err: unknown, fallback = SERVER): string {
  if (!(err instanceof ApiError)) return fallback;
  if (err.status === 0) return OFFLINE;
  // A 5xx from our API carries a sentence written for users (Shiprocket's reason,
  // "not connected yet"; crashes say only "Something went wrong"). A 5xx without
  // one (Cloudflare, a proxy) gets the generic line.
  if (err.status >= 500) return err.message || SERVER;
  if (err.status === 429) return RATE_LIMITED;
  return err.message || fallback;
}

/** Build an ApiError from a non-2xx response body. */
export function toApiError(status: number, body: unknown): ApiError {
  const msg =
    body && typeof body === "object" && "error" in body && typeof body.error === "string" ? body.error : "";
  return new ApiError(humanizeError(new ApiError(msg, status, body)), status, body);
}
