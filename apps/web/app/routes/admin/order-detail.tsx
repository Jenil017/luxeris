import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import type { Route } from "./+types/order-detail";
import { api, ApiError } from "~/lib/api";
import { pageMeta } from "~/lib/meta";
import { formatINR } from "@lux/core/format";
import { ALL_STATUSES, STATUS_LABEL, orderNumber } from "@lux/core/orders";
import OrderTracker from "~/components/order-tracker";

export const meta: Route.MetaFunction = () =>
  pageMeta({ title: "Order · Admin", noindex: true });

const fieldClass =
  "mt-1 w-full rounded-lg border border-line bg-cream px-3 py-2 text-sm outline-none focus:border-primary";

interface OrderRow {
  id: number;
  customerName: string;
  email: string;
  phone: string | null;
  address: string;
  city: string;
  state: string;
  pincode: string;
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  couponCode: string | null;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  courier: string | null;
  trackingNumber: string | null;
  createdAt: string;
}

interface OrderItem {
  id: number;
  orderId: number;
  name: string;
  variantLabel: string | null;
  qty: number;
  price: number;
}

interface OrderEvent {
  id: number;
  orderId: number;
  status: string;
  note: string | null;
  createdAt: string;
}

interface OrderDetail {
  order: OrderRow;
  items: OrderItem[];
  events: OrderEvent[];
}

export default function AdminOrderDetail() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  function load() {
    if (!id) return;
    api<OrderDetail>(`/admin/orders/${id}`)
      .then(setData)
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 404) setNotFound(true);
        else setError(err instanceof ApiError ? err.message : "Failed to load order.");
      });
  }

  useEffect(load, [id]);  

  async function handleStatusUpdate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    try {
      const formData = new FormData(e.currentTarget);
      await api(`/admin/orders/${id}/status`, { method: "POST", body: formData });
      // Refetch to get updated events list
      const updated = await api<OrderDetail>(`/admin/orders/${id}`);
      setData(updated);
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Failed to update status.");
    } finally {
      setSaving(false);
    }
  }

  if (notFound) {
    return (
      <div className="py-16 text-center">
        <p className="font-display text-2xl">Order not found</p>
        <p className="mt-2 text-sm text-muted">This order may not exist.</p>
        <Link to="/admin/orders" className="mt-4 inline-block text-sm text-primary hover:underline">
          ← All orders
        </Link>
      </div>
    );
  }

  if (error) {
    return <p className="mt-10 text-sm text-berry">{error}</p>;
  }

  if (!data) {
    return (
      <div>
        <div className="h-4 w-24 animate-pulse rounded bg-cream-dark" />
        <div className="mt-4 h-10 w-64 animate-pulse rounded bg-cream-dark" />
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
          <div className="space-y-4">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="h-32 animate-pulse rounded-card bg-cream-dark" />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-card bg-cream-dark" />
        </div>
      </div>
    );
  }

  const { order: o, items, events } = data;

  return (
    <div>
      <Link to="/admin/orders" className="text-sm text-muted hover:text-primary">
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
            ref={formRef}
            onSubmit={handleStatusUpdate}
            className="rounded-card border border-line bg-cream-dark p-5"
          >
            <h2 className="font-display text-xl">Update status</h2>

            <label className="mt-4 block">
              <span className="text-sm font-medium">Status</span>
              <select name="status" defaultValue={o.status} className={fieldClass}>
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s] ?? s}
                  </option>
                ))}
              </select>
            </label>
            <label className="mt-3 block">
              <span className="text-sm font-medium">Courier</span>
              <input name="courier" defaultValue={o.courier ?? ""} className={fieldClass} />
            </label>
            <label className="mt-3 block">
              <span className="text-sm font-medium">Tracking number</span>
              <input
                name="trackingNumber"
                defaultValue={o.trackingNumber ?? ""}
                className={fieldClass}
              />
            </label>
            <label className="mt-3 block">
              <span className="text-sm font-medium">Note (optional)</span>
              <input
                name="note"
                placeholder="e.g. Shipped via BlueDart"
                className={fieldClass}
              />
            </label>

            {saveError ? (
              <p className="mt-3 text-xs text-berry">{saveError}</p>
            ) : null}

            <button
              type="submit"
              disabled={saving}
              className="mt-4 w-full rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-cream transition-colors hover:bg-primary-dark disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save & record event"}
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
