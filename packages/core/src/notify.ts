// In-app bell rows + web push (D-12). Server-only. The bell row is the source of
// truth and is written first; the push is a best-effort nudge sent off the
// response path, so a push failure never loses a notification.
import { buildPushPayload } from "@block65/webcrypto-web-push";
import { eq, inArray } from "drizzle-orm";
import { db } from "./db";
import { notifications, pushSubscriptions } from "./db/schema";
import { formatINR } from "./format";
import { orderNumber } from "./orders";

export type NotificationType = "order_placed" | "order_cancelled";

/** Must be a `type` (not an interface) so buildPushPayload accepts it as JSON. */
type PushBody = { title: string; body: string; url: string };

interface SubRow {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export const pushConfigured = () =>
  !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT);

/** Never throws. Prunes a dead subscription (404 gone, 410 expired). */
async function sendPush(sub: SubRow, payload: PushBody): Promise<void> {
  try {
    const req = await buildPushPayload(
      { data: payload, options: { ttl: 24 * 3600, urgency: "high" } },
      { endpoint: sub.endpoint, expirationTime: null, keys: { auth: sub.auth, p256dh: sub.p256dh } },
      {
        subject: process.env.VAPID_SUBJECT ?? "",
        publicKey: process.env.VAPID_PUBLIC_KEY ?? "",
        privateKey: process.env.VAPID_PRIVATE_KEY ?? "",
      },
    );
    const res = await fetch(sub.endpoint, req);
    if (res.status === 404 || res.status === 410) {
      await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, sub.endpoint));
    } else if (!res.ok) {
      // 403 = VAPID key/subject mismatch, 400/413 = bad payload.
      console.error(JSON.stringify({ msg: "push rejected", status: res.status, host: new URL(sub.endpoint).host }));
    }
  } catch (err) {
    console.error(JSON.stringify({ msg: "push failed", error: String(err) }));
  }
}

/**
 * Write the bell rows, then push to every device bound to those users.
 * Never throws: a notification must never fail the order or cancel it describes.
 */
export async function notify(
  userIds: string[],
  n: { type: NotificationType; title: string; body?: string; url?: string },
): Promise<void> {
  const ids = [...new Set(userIds)].filter(Boolean);
  if (!ids.length) return;
  try {
    await db.insert(notifications).values(
      ids.map((userId) => ({ userId, type: n.type, title: n.title, body: n.body ?? null, url: n.url ?? null })),
    );
    if (!pushConfigured()) return;
    const subs = await db
      .select({ endpoint: pushSubscriptions.endpoint, p256dh: pushSubscriptions.p256dh, auth: pushSubscriptions.auth })
      .from(pushSubscriptions)
      .where(inArray(pushSubscriptions.userId, ids));
    const push = { title: n.title, body: n.body ?? "", url: n.url ?? "/" };
    await Promise.allSettled(subs.map((s) => sendPush(s, push)));
  } catch (err) {
    console.error(JSON.stringify({ msg: "notify failed", type: n.type, error: String(err) }));
  }
}

const ADMIN = ["admin"];

/** New order, for the admin bell. Call inside waitUntil. */
export const notifyOrderPlaced = (o: { id: number; total: number; paymentMethod: string; customerName: string; city: string }) =>
  notify(ADMIN, {
    type: "order_placed",
    title: `New order #${orderNumber(o.id)} · ${formatINR(o.total)}`,
    body: `${o.customerName}, ${o.city} · ${o.paymentMethod === "cod" ? "Cash on Delivery" : "Paid online"}`,
    url: `/orders/${o.id}`,
  });

/** Customer cancelled from their account, with their reason. Call inside waitUntil. */
export const notifyOrderCancelled = (o: { id: number; total: number; customerName: string; reason: string | null; refundDue: boolean }) =>
  notify(ADMIN, {
    type: "order_cancelled",
    title: `${o.refundDue ? "Refund due" : "Cancelled"}: order #${orderNumber(o.id)}`,
    body: [
      `${o.customerName} cancelled`,
      o.reason ? `Reason: ${o.reason}` : null,
      o.refundDue ? `Paid online ${formatINR(o.total)}, refund it from the order page` : "Cash on Delivery, nothing to refund",
    ]
      .filter(Boolean)
      .join(" · "),
    url: `/orders/${o.id}`,
  });
