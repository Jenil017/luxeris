"use client";

import { useActionState } from "react";
import { trackOrder, type TrackState } from "./actions";
import { STATUS_LABEL } from "@/lib/orders";
import { formatINR } from "@/lib/format";
import OrderTracker from "@/components/order-tracker";

const inputClass =
  "mt-1.5 w-full rounded-lg border border-line bg-cream px-4 py-2.5 text-sm outline-none focus:border-primary";

export default function TrackOrderForm() {
  const [state, formAction, pending] = useActionState<TrackState, FormData>(
    trackOrder,
    null,
  );
  const result = state?.result;

  return (
    <>
      {/* POST via Server Action — order# + email never land in the URL. */}
      <form action={formAction} className="mt-8 space-y-4">
        <label className="block">
          <span className="text-sm font-medium">Order number</span>
          <input
            name="order"
            inputMode="numeric"
            pattern="[0-9#\s]*"
            maxLength={40}
            placeholder="e.g. 1024"
            className={inputClass}
            required
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Email</span>
          <input
            name="email"
            type="email"
            maxLength={160}
            className={inputClass}
            required
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="rounded-full bg-primary px-7 py-3 text-sm font-medium text-cream transition-colors hover:bg-primary-dark disabled:opacity-60"
        >
          {pending ? "Tracking…" : "Track order"}
        </button>
      </form>

      {state?.error ? (
        <p className="mt-6 rounded-lg bg-berry/10 px-4 py-3 text-sm text-berry">
          {state.error}
        </p>
      ) : null}

      {result ? (
        <div className="mt-10 rounded-card border border-line p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
            <div>
              <p className="font-display text-2xl">#{result.number}</p>
              <p className="text-sm text-muted">
                Placed{" "}
                {new Date(result.createdAt).toLocaleDateString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
              </p>
            </div>
            <div className="text-right">
              <p className="font-medium">{formatINR(result.total)}</p>
              <p className="text-xs text-muted">
                {STATUS_LABEL[result.status] ?? result.status}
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
              status={result.status}
              courier={result.courier}
              trackingNumber={result.trackingNumber}
              events={result.events}
            />
          </div>
        </div>
      ) : null}
    </>
  );
}
