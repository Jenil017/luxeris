import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { orders, orderItems, orderEvents } from "@/lib/db/schema";
import { getCurrentUserId } from "@/lib/session";
import { orderIdFromNumber, orderNumber, STATUS_LABEL } from "@/lib/orders";
import { formatINR } from "@/lib/format";
import OrderTracker from "@/components/order-tracker";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Track your order" };

const inputClass =
  "mt-1.5 w-full rounded-lg border border-line bg-cream px-4 py-2.5 text-sm outline-none focus:border-primary";

export default async function TrackOrderPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string; email?: string }>;
}) {
  const { order: orderParam, email: emailParam } = await searchParams;

  let error: string | null = null;
  let result: {
    o: typeof orders.$inferSelect;
    items: (typeof orderItems.$inferSelect)[];
    events: (typeof orderEvents.$inferSelect)[];
  } | null = null;

  if (orderParam) {
    const id = orderIdFromNumber(orderParam);
    if (id) {
      const [o] = await db
        .select()
        .from(orders)
        .where(eq(orders.id, id))
        .limit(1);
      if (o) {
        const userId = await getCurrentUserId();
        const owns = !!userId && o.userId === userId;
        const emailOk =
          !!emailParam &&
          emailParam.trim().toLowerCase() === o.email.toLowerCase();
        if (owns || emailOk) {
          const [items, events] = await Promise.all([
            db.select().from(orderItems).where(eq(orderItems.orderId, id)),
            db
              .select()
              .from(orderEvents)
              .where(eq(orderEvents.orderId, id))
              .orderBy(asc(orderEvents.createdAt)),
          ]);
          result = { o, items, events };
        }
      }
    }

    // Uniform response for every failure mode (bad number, no such order, wrong
    // email) so order IDs can't be enumerated via differential messages.
    if (!result) {
      error =
        "We couldn't find an order matching those details. Please check the order number and the email used to place it.";
    }
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-16 sm:px-6">
      <p className="eyebrow text-primary">Orders</p>
      <h1 className="mt-3 font-display text-4xl sm:text-5xl">Track your order</h1>
      <p className="mt-3 text-muted">
        Enter your order number and email to see its progress.
      </p>

      <form method="get" className="mt-8 space-y-4">
        <label className="block">
          <span className="text-sm font-medium">Order number</span>
          <input
            name="order"
            placeholder="e.g. 1024"
            defaultValue={orderParam ?? ""}
            className={inputClass}
            required
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Email</span>
          <input
            name="email"
            type="email"
            defaultValue={emailParam ?? ""}
            className={inputClass}
            required
          />
        </label>
        <button
          type="submit"
          className="rounded-full bg-primary px-7 py-3 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
        >
          Track order
        </button>
      </form>

      {error ? (
        <p className="mt-6 rounded-lg bg-berry/10 px-4 py-3 text-sm text-berry">
          {error}
        </p>
      ) : null}

      {result ? (
        <div className="mt-10 rounded-card border border-line p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
            <div>
              <p className="font-display text-2xl">#{orderNumber(result.o.id)}</p>
              <p className="text-sm text-muted">
                Placed{" "}
                {new Date(result.o.createdAt).toLocaleDateString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
              </p>
            </div>
            <div className="text-right">
              <p className="font-medium">{formatINR(result.o.total)}</p>
              <p className="text-xs text-muted">
                {STATUS_LABEL[result.o.status] ?? result.o.status}
              </p>
            </div>
          </div>

          <ul className="border-b border-line py-4 text-sm text-muted">
            {result.items.map((it) => (
              <li key={it.id}>
                {it.qty}× {it.name}
                {it.variantLabel ? ` (${it.variantLabel})` : ""}
              </li>
            ))}
          </ul>

          <div className="pt-6">
            <OrderTracker
              status={result.o.status}
              courier={result.o.courier}
              trackingNumber={result.o.trackingNumber}
              events={result.events}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
