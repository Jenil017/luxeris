import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/session";
import { getOrderWithDetail } from "@/lib/order-detail";
import { orderIdFromNumber, orderNumber, STATUS_LABEL } from "@/lib/orders";
import { formatINR } from "@/lib/format";
import OrderTracker from "@/components/order-tracker";

export const dynamic = "force-dynamic";
export const metadata = { title: "Order details" };

export default async function CustomerOrderDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  // Must be a signed-in customer; bounce back here after login.
  const session = await getSession();
  if (!session || session.role !== "customer") {
    redirect(`/login?next=/account/orders/${id}`);
  }
  const userId = Number(session.sub);

  const orderId = orderIdFromNumber(id);
  if (!orderId) notFound();

  // Authorize by ownership only — no email, no manual entry. A 404 (rather than
  // a distinct "forbidden") keeps other customers' order numbers unenumerable.
  const detail = await getOrderWithDetail(orderId);
  if (!detail || detail.order.userId !== userId) notFound();

  const { order: o, items, events } = detail;

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <Link href="/account" className="text-sm text-muted hover:text-primary">
        ← Back to account
      </Link>

      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">Order #{orderNumber(o.id)}</h1>
          <p className="mt-1 text-muted">
            Placed{" "}
            {new Date(o.createdAt).toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })}
          </p>
        </div>
        <span className="rounded-full bg-cream-dark px-3 py-1 text-sm">
          {STATUS_LABEL[o.status] ?? o.status}
        </span>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
        {/* Left: tracking + items */}
        <div className="space-y-6">
          <section className="rounded-card border border-line p-5">
            <h2 className="font-display text-xl">Tracking</h2>
            <div className="mt-4">
              <OrderTracker
                status={o.status}
                courier={o.courier}
                trackingNumber={o.trackingNumber}
                events={events}
              />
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
                  <span className="font-medium">
                    {formatINR(it.price * it.qty)}
                  </span>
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
        </div>

        {/* Right: delivery address + help */}
        <aside className="space-y-6 lg:sticky lg:top-8 lg:self-start">
          <section className="rounded-card border border-line p-5">
            <h2 className="font-display text-xl">Delivery address</h2>
            <div className="mt-2 text-sm">
              <p className="font-medium">{o.customerName}</p>
              <p className="mt-1 text-muted">
                {o.address}, {o.city}, {o.state} — {o.pincode}
              </p>
              <p className="mt-1 text-muted">{o.phone}</p>
            </div>
          </section>

          <section className="rounded-card border border-line bg-cream-dark p-5 text-sm">
            <h2 className="font-display text-xl">Need help?</h2>
            <p className="mt-2 text-muted">
              Questions about this order? Our team is happy to help.
            </p>
            <Link
              href="/contact"
              className="mt-3 inline-block text-primary hover:underline"
            >
              Contact support →
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
