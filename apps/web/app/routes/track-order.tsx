import type { Route } from "./+types/track-order";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { api, ApiError } from "~/lib/api";
import { useSession } from "~/lib/session";
import OrderTracker from "~/components/order-tracker";
import { STATUS_LABEL } from "@lux/core/orders";
import { formatINR } from "@lux/core/format";
import { pageMeta } from "~/lib/meta";

export const meta: Route.MetaFunction = () =>
  pageMeta({ title: "Track your order", noindex: true });

interface TrackItem {
  id: number;
  name: string;
  variantLabel: string | null;
  qty: number;
}

interface TrackEvent {
  status: string;
  note: string | null;
  createdAt: string;
}

interface TrackResult {
  number: number;
  total: number;
  status: string;
  createdAt: string;
  courier: string | null;
  trackingNumber: string | null;
  items: TrackItem[];
  events: TrackEvent[];
}

const inputClass =
  "mt-1.5 w-full rounded-lg border border-line bg-cream px-4 py-2.5 text-sm outline-none focus:border-primary";

function TrackOrderForm() {
  const [result, setResult] = useState<TrackResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setResult(null);
    setPending(true);
    try {
      const data = await api<{ result: TrackResult }>("/track", {
        method: "POST",
        body: new FormData(e.currentTarget),
      });
      setResult(data.result);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Something went wrong. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      {/* POST via API — order# + email never land in the URL. */}
      <form onSubmit={handleSubmit} className="mt-8 space-y-4">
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

      {error ? (
        <p className="mt-6 rounded-lg bg-berry/10 px-4 py-3 text-sm text-berry">{error}</p>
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

export default function TrackOrderRoute() {
  const navigate = useNavigate();
  const session = useSession();

  // Signed-in customers track from their order history — this public form is
  // guest-only. Redirect once session is known.
  useEffect(() => {
    if (session) navigate("/account", { replace: true });
  }, [session, navigate]);

  // While session state is unknown (SSR / hydration), render the page normally;
  // the redirect fires on the client once session is confirmed.
  if (session) return null;

  return (
    <div className="mx-auto max-w-xl px-4 py-16 sm:px-6">
      <p className="eyebrow text-primary">Orders</p>
      <h1 className="mt-3 font-display text-4xl sm:text-5xl">Track your order</h1>
      <p className="mt-3 text-muted">
        Enter your order number and email to see its progress.
      </p>

      <TrackOrderForm />
    </div>
  );
}
