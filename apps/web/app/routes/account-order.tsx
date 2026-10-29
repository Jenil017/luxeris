import type { Route } from "./+types/account-order";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { api } from "~/lib/api";
import RequireRole from "~/components/require-role";
import OrderTracker from "~/components/order-tracker";
import { STATUS_LABEL, orderNumber } from "@lux/core/orders";
import { formatINR } from "@lux/core/format";
import { pageMeta } from "~/lib/meta";

export const meta: Route.MetaFunction = () =>
  pageMeta({ title: "Order details", noindex: true });

interface OrderItem {
  id: number;
  name: string;
  variantLabel: string | null;
  price: number;
  qty: number;
}

interface OrderEvent {
  status: string;
  note: string | null;
  createdAt: string;
}

interface OrderDetail {
  order: {
    id: number;
    status: string;
    paymentMethod: string;
    paymentStatus: string;
    courier: string | null;
    trackingNumber: string | null;
    customerName: string;
    phone: string;
    address: string;
    city: string;
    state: string;
    pincode: string;
    subtotal: number;
    discount: number;
    shipping: number;
    total: number;
    couponCode: string | null;
    createdAt: string;
  };
  items: OrderItem[];
  events: OrderEvent[];
}

function OrderDetailContent({ orderId }: { orderId: string }) {
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<OrderDetail>(`/account/orders/${orderId}`)
      .then(setDetail)
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [orderId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="h-4 w-24 animate-pulse rounded bg-cream-dark" />
        <div className="mt-4 h-10 w-64 animate-pulse rounded bg-cream-dark" />
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
          <div className="space-y-4">
            <div className="h-48 animate-pulse rounded-card bg-cream-dark" />
            <div className="h-32 animate-pulse rounded-card bg-cream-dark" />
          </div>
        </div>
      </div>
    );
  }

  if (notFound || !detail) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <Link to="/account" className="text-sm text-muted hover:text-primary">
          ← Back to account
        </Link>
        <p className="mt-8 text-muted">Order not found.</p>
      </div>
    );
  }

  const { order: o, items, events } = detail;

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <Link to="/account" className="text-sm text-muted hover:text-primary">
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
              to="/contact"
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

export default function AccountOrderRoute() {
  const { id } = useParams<{ id: string }>();
  return (
    <RequireRole role="customer">
      <OrderDetailContent orderId={id ?? ""} />
    </RequireRole>
  );
}
