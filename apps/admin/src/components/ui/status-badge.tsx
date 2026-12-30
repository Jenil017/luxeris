// The one place order/payment/product states map to a look. Meaning is always
// in the label; colour only reinforces it. Unknown values fall back to neutral.
import { STATUS_LABEL } from "@lux/core/orders";
import { cx } from "../../lib";

const NEUTRAL = "bg-cream-dark text-muted ring-line";

const ORDER_STYLE: Record<string, string> = {
  confirmed: "bg-amber-50 text-amber-800 ring-amber-200",
  packed: "bg-sky-50 text-sky-800 ring-sky-200",
  shipped: "bg-indigo-50 text-indigo-800 ring-indigo-200",
  out_for_delivery: "bg-violet-50 text-violet-800 ring-violet-200",
  delivered: "bg-primary/10 text-primary-dark ring-primary/25",
  cancelled: "bg-berry/10 text-berry ring-berry/25",
  rto: "bg-orange-50 text-orange-800 ring-orange-200",
};

const PAYMENT_STYLE: Record<string, string> = {
  paid: "bg-primary/10 text-primary-dark ring-primary/25",
  pending: "bg-amber-50 text-amber-800 ring-amber-200",
  refunded: NEUTRAL,
};

/** Filter / export labels; the badge is more specific per method (see PaymentBadge). */
export const PAYMENT_LABEL: Record<string, string> = { paid: "Paid", pending: "Unpaid", refunded: "Refunded" };
export const METHOD_LABEL: Record<string, string> = { cod: "COD", cashfree: "Online" };

// "Pending" alone didn't say what was pending: for COD it's cash the courier collects.
const pendingLabel = (method?: string) => (method === "cod" ? "Cash due" : "Not paid");

function Pill({ className, children }: { className: string; children: string }) {
  return (
    <span className={cx("inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset", className)}>
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return <Pill className={ORDER_STYLE[status] ?? NEUTRAL}>{STATUS_LABEL[status] ?? status}</Pill>;
}

export function PaymentBadge({ status, method }: { status: string; method?: string }) {
  return <Pill className={PAYMENT_STYLE[status] ?? NEUTRAL}>{status === "pending" ? pendingLabel(method) : (PAYMENT_LABEL[status] ?? status)}</Pill>;
}

/** Booleans/simple states read as dot + text, not a pill. */
export function ProductState({ active, deleted }: { active: boolean; deleted: boolean }) {
  const [dot, label] = deleted ? ["bg-berry", "Deleted"] : active ? ["bg-leaf", "Active"] : ["bg-muted/50", "Inactive"];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm">
      <span className={cx("size-2 rounded-full", dot)} aria-hidden="true" />
      {label}
    </span>
  );
}

/** Stock with its alert level, from Settings → Stock alerts. */
export function StockLevel({ n, lowAt, criticalAt }: { n: number; lowAt: number; criticalAt: number }) {
  if (n <= 0) return <span className="font-medium text-berry">{n} · Out</span>;
  if (n <= criticalAt) return <span className="font-medium text-berry">{n} · Reorder</span>;
  return <span className={cx(n <= lowAt && "font-medium text-ink")}>{n <= lowAt ? `${n} · Low` : n}</span>;
}
