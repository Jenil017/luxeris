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
};

const PAYMENT_STYLE: Record<string, string> = {
  paid: "bg-primary/10 text-primary-dark ring-primary/25",
  pending: "bg-amber-50 text-amber-800 ring-amber-200",
};

export const PAYMENT_LABEL: Record<string, string> = { paid: "Paid", pending: "Pending" };
export const METHOD_LABEL: Record<string, string> = { cod: "COD", cashfree: "Online" };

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

export function PaymentBadge({ status }: { status: string }) {
  return <Pill className={PAYMENT_STYLE[status] ?? NEUTRAL}>{PAYMENT_LABEL[status] ?? status}</Pill>;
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
