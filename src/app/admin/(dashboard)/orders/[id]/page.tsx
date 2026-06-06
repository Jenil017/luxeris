import { notFound } from "next/navigation";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { orders, orderItems, orderEvents } from "@/lib/db/schema";
import { updateOrderStatus } from "@/lib/actions/admin";
import { ALL_STATUSES, STATUS_LABEL, orderNumber } from "@/lib/orders";
import { formatINR } from "@/lib/format";
import OrderTracker from "@/components/order-tracker";

export const dynamic = "force-dynamic";

const field =
  "mt-1 w-full rounded-lg border border-line bg-cream px-3 py-2 text-sm outline-none focus:border-primary";

export default async function AdminOrderDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const orderId = Number(id);
  if (!Number.isFinite(orderId)) notFound();

  const [o] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!o) notFound();

  const [items, events] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, orderId)),
    db
      .select()
      .from(orderEvents)
      .where(eq(orderEvents.orderId, orderId))
      .orderBy(asc(orderEvents.createdAt)),
  ]);

  return (
    <div>
      <Link href="/admin/orders" className="text-sm text-muted hover:text-primary">
        ← All orders
      </Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-4xl">Order #{orderNumber(o.id)}</h1>
        <span className="rounded-full bg-cream-dark px-3 py-1 text-sm">
          {STATUS_LABEL[o.status] ?? o.status}
        </span>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
        {/* Left: details */}
        <div className="space-y-6">
          <section className="rounded-card border border-line p-5">
            <h2 className="font-display text-xl">Customer</h2>
            <div className="mt-2 text-sm">
              <p className="font-medium">{o.customerName}</p>
              <p className="text-muted">{o.email}</p>
              <p className="text-muted">{o.phone}</p>
              <p className="mt-2 text-muted">
                {o.address}, {o.city}, {o.state} — {o.pincode}
              </p>
            </div>
          </section>

          <section className="rounded-card border border-line p-5">
            <h2 className="font-display text-xl">Items</h2>
            <ul className="mt-3 divide-y divide-line text-sm">
              {items.map((it) => (
                <li key={it.id} className="flex justify-between py-2">
                  <span>
                    {it.qty}× {it.name}
                    {it.variantLabel ? ` (${it.variantLabel})` : ""}
                  </span>
                  <span className="font-medium">{formatINR(it.price * it.qty)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Subtotal</dt>
                <dd>{formatINR(o.subtotal)}</dd>
              </div>
              {o.discount > 0 ? (
                <div className="flex justify-between text-leaf">
                  <dt>Discount{o.couponCode ? ` (${o.couponCode})` : ""}</dt>
                  <dd>−{formatINR(o.discount)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between">
                <dt className="text-muted">Shipping</dt>
                <dd>{o.shipping === 0 ? "Free" : formatINR(o.shipping)}</dd>
              </div>
              <div className="flex justify-between border-t border-line pt-1 font-semibold">
                <dt>Total</dt>
                <dd>{formatINR(o.total)}</dd>
              </div>
              <div className="flex justify-between pt-1 text-xs text-muted">
                <dt>Payment</dt>
                <dd>
                  {o.paymentMethod.toUpperCase()} · {o.paymentStatus}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-card border border-line p-5">
            <h2 className="font-display text-xl">Progress</h2>
            <div className="mt-4">
              <OrderTracker
                status={o.status}
                courier={o.courier}
                trackingNumber={o.trackingNumber}
                events={events}
              />
            </div>
          </section>
        </div>

        {/* Right: manage */}
        <aside className="lg:sticky lg:top-8 lg:self-start">
          <form
            action={updateOrderStatus}
            className="rounded-card border border-line bg-cream-dark p-5"
          >
            <h2 className="font-display text-xl">Update status</h2>
            <input type="hidden" name="id" value={o.id} />

            <label className="mt-4 block">
              <span className="text-sm font-medium">Status</span>
              <select name="status" defaultValue={o.status} className={field}>
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s] ?? s}
                  </option>
                ))}
              </select>
            </label>
            <label className="mt-3 block">
              <span className="text-sm font-medium">Courier</span>
              <input name="courier" defaultValue={o.courier ?? ""} className={field} />
            </label>
            <label className="mt-3 block">
              <span className="text-sm font-medium">Tracking number</span>
              <input
                name="trackingNumber"
                defaultValue={o.trackingNumber ?? ""}
                className={field}
              />
            </label>
            <label className="mt-3 block">
              <span className="text-sm font-medium">Note (optional)</span>
              <input
                name="note"
                placeholder="e.g. Shipped via BlueDart"
                className={field}
              />
            </label>
            <button
              type="submit"
              className="mt-4 w-full rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
            >
              Save & record event
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
