import type { Context, MiddlewareHandler } from "hono";
import { getSession } from "@lux/core/session";
import type { SessionPayload } from "@lux/core/auth";

export interface Env {
  RL_STRICT: RateLimit;
  RL_STANDARD: RateLimit;
  MEDIA: R2Bucket;
  WEB_ORIGIN: string;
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

/** Rejects with 401 unless a valid, unrevoked token for `role` is present. */
export const requireRole =
  (role: SessionPayload["role"]): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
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

/** Clamp `?page=` and `?q=` for admin listings. */
export function listParams(c: Ctx) {
  const q = (c.req.query("q") ?? "").trim().slice(0, 100);
  const page = Math.max(1, Math.min(10_000, Number(c.req.query("page")) || 1));
  return { q, page };
}
