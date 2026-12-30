// Admin bell + web-push subscription (D-12). Mounted under /admin, so the
// admin-origin lock applies; every read and write is scoped to the caller.
import { Hono } from "hono";
import { z } from "zod";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { db } from "@lux/core/db";
import { notifications, pushSubscriptions } from "@lux/core/db/schema";
import { pushConfigured } from "@lux/core/notify";
import { intParam, readJson, requireRole, type AppEnv, type Ctx } from "../lib";

const me = (c: Ctx) => c.get("session").sub;

// Matches the browser's PushSubscription.toJSON(). Push services are https only.
const https = z.url({ protocol: /^https$/ }).max(1000);
const subscribeSchema = z.object({
  endpoint: https,
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
const unsubscribeSchema = z.object({ endpoint: https });
const readSchema = z.object({ id: z.number().int().positive().optional() });

export const notificationRoutes = new Hono<AppEnv>()
  .use(requireRole("admin"))

  .get("/notifications", async (c) => {
    const limit = Math.min(intParam(c, "limit") ?? 20, 50);
    const offset = intParam(c, "offset") ?? 0;
    const rows = await db
      .select({
        id: notifications.id,
        type: notifications.type,
        title: notifications.title,
        body: notifications.body,
        url: notifications.url,
        readAt: notifications.readAt,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(eq(notifications.userId, me(c)))
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(limit)
      .offset(offset);
    return c.json({ notifications: rows });
  })

  .get("/notifications/unread-count", async (c) => {
    const [{ n }] = await db
      .select({ n: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, me(c)), isNull(notifications.readAt)));
    return c.json({ count: n });
  })

  // One row, or all of them when no id is sent.
  .post("/notifications/read", async (c) => {
    const parsed = readSchema.safeParse((await readJson(c.req.raw)) ?? {});
    if (!parsed.success) return c.json({ error: "Invalid request" }, 400);
    const { id } = parsed.data;
    await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.userId, me(c)), isNull(notifications.readAt), id ? eq(notifications.id, id) : undefined));
    return c.json({ ok: true });
  })

  // The public key comes from the API, so the browser always subscribes with the
  // pair the Worker signs with (no build-time copy that can drift).
  .get("/push/key", (c) => c.json({ publicKey: pushConfigured() ? (process.env.VAPID_PUBLIC_KEY ?? null) : null }))

  .post("/push/subscribe", async (c) => {
    const parsed = subscribeSchema.safeParse(await readJson(c.req.raw));
    if (!parsed.success) return c.json({ error: "Invalid subscription" }, 400);
    const { endpoint, keys } = parsed.data;
    // Upsert on the endpoint: one browser, bound to whoever is signed in now.
    await db
      .insert(pushSubscriptions)
      .values({ userId: me(c), endpoint, p256dh: keys.p256dh, auth: keys.auth })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: { userId: me(c), p256dh: keys.p256dh, auth: keys.auth },
      });
    return c.json({ ok: true });
  })

  .post("/push/unsubscribe", async (c) => {
    const parsed = unsubscribeSchema.safeParse(await readJson(c.req.raw));
    if (!parsed.success) return c.json({ error: "Invalid request" }, 400);
    await db
      .delete(pushSubscriptions)
      .where(and(eq(pushSubscriptions.userId, me(c)), eq(pushSubscriptions.endpoint, parsed.data.endpoint)));
    return c.json({ ok: true });
  });
