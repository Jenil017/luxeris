import { Hono } from "hono";
import { z } from "zod";
import { db } from "@lux/core/db";
import { analyticsEvents } from "@lux/core/db/schema";
import { ANALYTICS_EVENTS } from "@lux/core/analytics";
import { throttle, type AppEnv } from "../lib";

const eventSchema = z.object({
  name: z.enum(ANALYTICS_EVENTS),
  sessionId: z.string().regex(/^[a-z0-9]{8,40}$/),
  path: z.string().max(200).optional(),
  slug: z.string().regex(/^[a-z0-9-]{1,80}$/).optional(),
  value: z.number().int().min(0).max(10_000_000).optional(),
  paymentMethod: z.enum(["cod", "cashfree"]).optional(),
});

// Fire-and-forget funnel events from the storefront (sent with sendBeacon as
// text/plain, so no CORS preflight). Always 204: a tracker never shows errors.
export const events = new Hono<AppEnv>().post("/events", async (c) => {
  const origin = c.req.header("origin");
  const allowed = c.env.WEB_ORIGIN.split(",").map((o) => o.trim());
  if (!origin || !allowed.includes(origin)) return c.body(null, 204);
  if (await throttle(c, "events", "standard")) return c.body(null, 204);

  let raw: unknown;
  try {
    raw = JSON.parse(await c.req.text());
  } catch {
    return c.body(null, 204);
  }
  const parsed = eventSchema.safeParse(raw);
  if (parsed.success) await db.insert(analyticsEvents).values(parsed.data);
  return c.body(null, 204);
});
