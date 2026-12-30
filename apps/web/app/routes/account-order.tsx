import type { Route } from "./+types/account-order";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { api } from "@lux/ui/api";
import { showError } from "@lux/ui/error-dialog";
import RequireRole from "@lux/ui/require-role";
import OrderTracker from "@lux/ui/order-tracker";
import { CUSTOMER_CANCELLABLE, STATUS_LABEL, orderNumber } from "@lux/core/orders";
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
  /** Admin-managed reasons; empty once the order can't be cancelled. */
  cancelReasons: { key: string; label: string }[];
}

function OrderDetailContent({ orderId }: { orderId: string }) {
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(
    () =>
      api<OrderDetail>(`/account/orders/${orderId}`)
        .then(setDetail)
        .catch(() => setNotFound(true))
        .finally(() => setLoading(false)),
    [orderId],
  );
  useEffect(() => {
    load();
  }, [load]);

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

          {CUSTOMER_CANCELLABLE.includes(o.status) ? (
            <CancelOrder
              orderId={orderId}
              paidOnline={o.paymentMethod === "cashfree" && o.paymentStatus === "paid"}
              reasons={detail.cancelReasons ?? []}
              onCancelled={load}
            />
          ) : null}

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

/** Two-step cancel (pick a reason, then confirm) so a stray tap can't cancel an order. */
function CancelOrder({
  orderId,
  paidOnline,
  reasons,
  onCancelled,
}: {
  orderId: string;
  paidOnline: boolean;
  reasons: { key: string; label: string }[];
  onCancelled: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState(false);

  async function cancel() {
    if (busy) return;
    if (reasons.length && !reason) {
      setReasonError(true);
      document.getElementById("cancel-reason")?.focus();
      return;
    }
    setBusy(true);
    try {
      await api(`/account/orders/${orderId}/cancel`, { body: { reason: reason || undefined } });
      onCancelled();
    } catch (err) {
      showError(err, { fallback: "We couldn't cancel this order. Please try again." });
      setBusy(false);
    }
  }

  return (
    <section className="rounded-card border border-line p-5 text-sm">
      <h2 className="font-display text-xl">Changed your mind?</h2>
      <p className="mt-2 text-muted">
        You can cancel until the order ships.
        {paidOnline ? " Online payments are refunded to the original method once we process the cancellation." : ""}
      </p>
      {confirming && reasons.length ? (
        <label className="mt-4 block">
          <span className="block font-medium">Why are you cancelling?</span>
          <select
            id="cancel-reason"
            value={reason}
            disabled={busy}
            aria-invalid={reasonError || undefined}
            aria-describedby={reasonError ? "cancel-reason-error" : undefined}
            onChange={(e) => {
              setReason(e.target.value);
              setReasonError(false);
            }}
            className="mt-1.5 min-h-11 w-full rounded-lg border border-line-strong bg-cream px-3"
          >
            <option value="">Choose a reason</option>
            {reasons.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
          {reasonError ? (
            <span id="cancel-reason-error" role="alert" className="mt-1.5 block text-berry">
              Choose a reason to continue.
            </span>
          ) : null}
        </label>
      ) : null}
      {confirming ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={cancel}
            disabled={busy}
            className="min-h-11 rounded-full bg-berry px-5 font-medium text-cream disabled:opacity-60"
          >
            {busy ? "Cancelling…" : "Yes, cancel order"}
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            disabled={busy}
            className="min-h-11 rounded-full border border-line-strong/50 px-5 font-medium"
          >
            Keep it
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="mt-4 min-h-11 rounded-full border border-line-strong/50 px-5 font-medium transition-colors hover:border-berry hover:text-berry"
        >
          Cancel order
        </button>
      )}
    </section>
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
