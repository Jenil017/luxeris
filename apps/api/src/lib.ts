import type { Context, MiddlewareHandler } from "hono";
import type { ZodError } from "zod";
import { getSession } from "@lux/core/session";
import type { SessionPayload } from "@lux/core/auth";

export interface Env {
  RL_STRICT: RateLimit;
  RL_STANDARD: RateLimit;
  MEDIA: R2Bucket;
  WEB_ORIGIN: string;
  ADMIN_ORIGIN: string;
  R2_PUBLIC_URL: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: { session: SessionPayload; token: string };
};
export type Ctx = Context<AppEnv>;

export const clientIp = (c: Ctx) =>
  c.req.header("cf-connecting-ip") ?? c.req.header("x-forwarded-for") ?? "unknown";

export const bearer = (c: Ctx) =>
  c.req.header("authorization")?.match(/^Bearer (.+)$/)?.[1];

/**
 * Per-IP throttle for a scope. Returns a user-facing error once exceeded.
 * ponytail: Workers Rate Limiting counters are per-location and the window is
 * 60s (not the old 15 min); move to a Durable Object if exact global limits matter.
 */
export async function throttle(
  c: Ctx,
  scope: string,
  tier: "strict" | "standard" = "strict",
): Promise<string | null> {
  const limiter = tier === "strict" ? c.env.RL_STRICT : c.env.RL_STANDARD;
  const { success } = await limiter.limit({ key: `${scope}:${clientIp(c)}` });
  return success ? null : "Too many attempts. Please wait a minute and try again.";
}

/** Who did it, for audit rows written by admin routes. */
export const actorMeta = (c: Ctx) => ({ actor: "admin", ip: clientIp(c), userAgent: c.req.header("user-agent") });

/** Rejects with 401 unless a valid, unrevoked token for `role` is present. */
export const requireRole =
  (role: SessionPayload["role"]): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    // Every /admin sub-router adds this middleware and Hono runs all of them on
    // each /admin/* request: check the session (a DB read) once.
    if (c.get("session")?.role === role) return next();
    const token = bearer(c);
    const session = await getSession(token);
    if (!session || session.role !== role || !token) {
      return c.json({ error: "Unauthorized" }, 401);
    }
    c.set("session", session);
    c.set("token", token);
    await next();
  };

/** Read a trimmed string field from FormData. */
export const field = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim();

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_RE = /^[6-9]\d{9}$/;
export const PINCODE_RE = /^\d{6}$/;

/* ---------- Query-string parsing for admin lists (never trust the client) ---------- */

export const textParam = (c: Ctx, name: string, max = 100) =>
  (c.req.query(name) ?? "").trim().slice(0, max);

/** Comma-separated multi-select, filtered to the allowed values. */
export function listParam<T extends string>(c: Ctx, name: string, allowed: readonly T[]): T[] {
  const raw = (c.req.query(name) ?? "").split(",").map((v) => v.trim());
  return raw.filter((v): v is T => (allowed as readonly string[]).includes(v));
}

/** NaN-safe non-negative integer, or null when absent/invalid. */
export function intParam(c: Ctx, name: string): number | null {
  const raw = c.req.query(name);
  if (raw == null || raw === "") return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

/** `YYYY-MM-DD` → start (or end) of that day in IST, the store's timezone. */
export function dateParam(c: Ctx, name: string, endOfDay = false): Date | null {
  const raw = c.req.query(name) ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const d = new Date(`${raw}T${endOfDay ? "23:59:59.999" : "00:00:00"}+05:30`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function oneOf<T extends string>(c: Ctx, name: string, allowed: readonly T[]): T | null {
  const v = c.req.query(name) ?? "";
  return (allowed as readonly string[]).includes(v) ? (v as T) : null;
}

/** Parsed JSON body, or undefined when it isn't JSON (the schema then rejects it). */
export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return undefined;
  }
}

/** Zod issues → `{ field: message }`, the shape the admin forms render inline (first issue per field). */
export function fieldErrors(err: ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "_";
    out[key] ??= issue.message;
  }
  return out;
}
