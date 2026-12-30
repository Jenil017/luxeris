import type { Route } from "./+types/order-confirmation";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { CheckIcon, XIcon } from "@lux/ui/icons";
import { api, ApiError } from "@lux/ui/api";
import RequireRole from "@lux/ui/require-role";
import { formatINR } from "@lux/core/format";
import { useCart } from "~/components/cart-context";
import type { CashfreeStatus } from "~/components/checkout-client";
import { pageMeta } from "~/lib/meta";

export const meta: Route.MetaFunction = () => pageMeta({ title: "Your order", noindex: true });

// A slow UPI or bank payment can take a while to settle: ask every 5 s for 2 min,
// then hand over to the webhook + email (the order is created either way).
const POLL_MS = 5_000;
const POLL_TRIES = 24;

type View =
  | { kind: "checking" }
  | { kind: "placed"; number: string; total: number; paidOnline: boolean; demo: boolean }
  | { kind: "pending"; slow: boolean }
  | { kind: "failed" }
  | { kind: "review" }
  | { kind: "missing" };

const primaryBtn =
  "inline-flex min-h-12 items-center rounded-full bg-primary px-7 text-sm font-medium text-cream transition-[background-color,transform] duration-300 hover:bg-primary-dark active:scale-[0.98]";
const secondaryBtn =
  "inline-flex min-h-12 items-center rounded-full border border-line px-7 text-sm font-medium text-ink transition-colors hover:border-primary hover:text-primary";

function Shell({ icon, title, children, actions }: { icon: ReactNode; title: string; children: ReactNode; actions: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center sm:px-6">
      {icon}
      <h1 className="mt-6 font-display text-4xl">{title}</h1>
      <div className="mt-4 text-muted" aria-live="polite">
        {children}
      </div>
      <div className="mt-10 flex flex-wrap justify-center gap-3">{actions}</div>
    </div>
  );
}

const badge = (tone: string, icon: ReactNode) => (
  <span className={`flex h-16 w-16 items-center justify-center rounded-full text-cream ${tone}`}>{icon}</span>
);

const spinner = (
  <span role="status" aria-label="Checking" className="h-16 w-16 animate-spin rounded-full border-4 border-line border-t-primary motion-reduce:animate-none" />
);

const shopLinks = (
  <>
    <Link to="/shop" className={primaryBtn}>Continue shopping</Link>
    <Link to="/account" className={secondaryBtn}>My orders</Link>
  </>
);

/** Checks an online payment with the API until it settles. */
function useCashfreeStatus(cfOrderId: string, onView: (v: View) => void) {
  const navigate = useNavigate();
  const { clear } = useCart();
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    async function check(attempt: number) {
      let s: CashfreeStatus;
      try {
        s = await api<CashfreeStatus>(`/cashfree/orders/${cfOrderId}`);
      } catch (err) {
        if (!live) return;
        if (err instanceof ApiError && err.status === 404) return onView({ kind: "missing" });
        s = { state: "pending" }; // network blip or throttled: keep checking
      }
      if (!live) return;
      if (s.state === "paid") {
        clear();
        // A reload or shared link now shows the order itself, not the payment check.
        navigate(`/order-confirmation?order=${s.number}`, { replace: true });
        return;
      }
      if (s.state === "failed") return onView({ kind: "failed" });
      if (s.state === "review") return onView({ kind: "review" });
      const slow = attempt + 1 >= POLL_TRIES;
      onView({ kind: "pending", slow });
      if (!slow) timer = setTimeout(() => check(attempt + 1), POLL_MS);
    }
    check(0);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [cfOrderId, clear, navigate, onView]);
}

/** Confirms the order exists and belongs to this customer before saying anything. */
function usePlacedOrder(number: string, demo: boolean, onView: (v: View) => void) {
  useEffect(() => {
    let live = true;
    api<{ order: { total: number; paymentMethod: string; paymentStatus: string } }>(`/account/orders/${encodeURIComponent(number)}`)
      .then(({ order }) => {
        if (!live) return;
        onView({ kind: "placed", number, total: order.total, paidOnline: order.paymentMethod === "cashfree" && order.paymentStatus === "paid", demo });
      })
      .catch(() => live && onView({ kind: "missing" }));
    return () => {
      live = false;
    };
  }, [number, demo, onView]);
}

function CashfreeCheck({ cf, onView }: { cf: string; onView: (v: View) => void }) {
  useCashfreeStatus(cf, onView);
  return null;
}

function PlacedCheck({ number, demo, onView }: { number: string; demo: boolean; onView: (v: View) => void }) {
  usePlacedOrder(number, demo, onView);
  return null;
}

function Confirmation() {
  const [params] = useSearchParams();
  const cf = params.get("cf") ?? "";
  const order = params.get("order") ?? "";
  const demo = params.get("method") === "demo";
  // setView is stable, so the checks' effects never restart on a re-render.
  const [view, onView] = useState<View>(cf || order ? { kind: "checking" } : { kind: "missing" });

  let body: ReactNode;
  switch (view.kind) {
    case "checking":
      body = <Shell icon={spinner} title="Checking your order…" actions={null}>One moment.</Shell>;
      break;
    case "pending":
      body = view.slow ? (
        <Shell icon={badge("bg-primary", <CheckIcon size={32} />)} title="Your bank is still confirming" actions={shopLinks}>
          <p>
            This sometimes takes a few minutes with UPI. Don't pay again: we'll email you as soon as the payment is
            confirmed, and the order will appear in your account. If it fails, no money is taken (or it is refunded by
            your bank automatically).
          </p>
        </Shell>
      ) : (
        <Shell icon={spinner} title="Confirming your payment…" actions={null}>
          <p>Waiting for your bank. Please keep this page open and don't pay again.</p>
        </Shell>
      );
      break;
    case "failed":
      body = (
        <Shell
          icon={badge("bg-berry", <XIcon size={32} />)}
          title="Payment not completed"
          actions={
            <>
              <Link to="/checkout" className={primaryBtn}>Try again</Link>
              <Link to="/cart" className={secondaryBtn}>Back to bag</Link>
            </>
          }
        >
          <p>No money was taken, and your bag is saved. You can pay again or choose Cash on Delivery.</p>
        </Shell>
      );
      break;
    case "review":
      body = (
        <Shell icon={badge("bg-primary", <CheckIcon size={32} />)} title="We're checking your payment" actions={shopLinks}>
          <p>Your payment reached us, but it needs a quick check by our team. We'll email you shortly. Please don't pay again.</p>
        </Shell>
      );
      break;
    case "missing":
      body = (
        <Shell icon={badge("bg-muted", <XIcon size={32} />)} title="We couldn't find this order" actions={shopLinks}>
          <p>Check your orders in your account, or message us on WhatsApp if something looks wrong.</p>
        </Shell>
      );
      break;
    case "placed":
      body = (
        <Shell
          icon={badge("bg-leaf", <CheckIcon size={32} />)}
          title={view.paidOnline ? "Payment successful!" : "Order placed!"}
          actions={
            <>
              <Link to="/shop" className={primaryBtn}>Continue shopping</Link>
              <Link to="/" className={secondaryBtn}>Back to home</Link>
            </>
          }
        >
          <p>
            {view.paidOnline
              ? "Thank you for your order. A confirmation has been sent to your email."
              : `Thank you for your order. You'll pay ${formatINR(view.total)} in cash when it arrives.`}
          </p>
          <div className="mx-auto mt-8 w-fit rounded-card border border-line bg-cream-dark px-6 py-4">
            <p className="text-xs uppercase tracking-wider text-muted">Order number</p>
            <p className="mt-1 font-display text-2xl text-ink">#{view.number}</p>
            <Link to={`/account/orders/${view.number}`} className="mt-2 inline-block text-sm text-primary hover:underline">
              Track your order →
            </Link>
          </div>
          {view.demo ? (
            <p className="mx-auto mt-6 max-w-sm rounded-lg bg-sage/40 px-4 py-3 text-xs text-primary">
              Demo mode: no real payment was taken (no Cashfree keys on this server).
            </p>
          ) : null}
        </Shell>
      );
      break;
  }

  return (
    <>
      {cf ? <CashfreeCheck key={cf} cf={cf} onView={onView} /> : order ? <PlacedCheck key={order} number={order} demo={demo} onView={onView} /> : null}
      {body}
    </>
  );
}

export default function OrderConfirmationRoute() {
  return (
    <RequireRole role="customer">
      <Confirmation />
    </RequireRole>
  );
}
