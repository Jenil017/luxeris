// Order fulfillment / tracking helpers (shared by storefront + admin).

export const FULFILLMENT_STEPS = [
  { key: "confirmed", label: "Order Confirmed" },
  { key: "packed", label: "Packed" },
  { key: "shipped", label: "Shipped" },
  { key: "out_for_delivery", label: "Out for Delivery" },
  { key: "delivered", label: "Delivered" },
] as const;

export type FulfillmentStatus =
  | (typeof FULFILLMENT_STEPS)[number]["key"]
  | "cancelled"
  | "rto";

export const TRACKABLE_STATUSES = FULFILLMENT_STEPS.map((s) => s.key);
// rto = the courier couldn't deliver and is bringing the parcel back (common on COD).
export const ALL_STATUSES: string[] = [...TRACKABLE_STATUSES, "cancelled", "rto"];
/** End states: nothing moves an order out of these. */
export const FINAL_STATUSES: readonly string[] = ["delivered", "cancelled", "rto"];

export const STATUS_LABEL: Record<string, string> = {
  ...Object.fromEntries(FULFILLMENT_STEPS.map((s) => [s.key, s.label])),
  cancelled: "Cancelled",
  rto: "Returned to sender",
};

/** Statuses in which a customer may cancel their own order (before it ships). */
export const CUSTOMER_CANCELLABLE: readonly string[] = ["confirmed", "packed"];

/** Index of a status within the linear tracker (-1 if not trackable). */
export function stepIndex(status: string): number {
  return TRACKABLE_STATUSES.indexOf(
    status as (typeof TRACKABLE_STATUSES)[number],
  );
}

/**
 * Statuses an order may move to from `from`. Forward only along the tracker
 * (skipping steps is fine); cancel any time before delivery; returned-to-sender
 * once it has shipped; delivered, cancelled and rto are final. Backward moves
 * used to be allowed and left the customer's tracker with timestamps out of order.
 */
export function nextStatuses(from: string): string[] {
  if (FINAL_STATUSES.includes(from)) return [];
  const i = stepIndex(from);
  const shipped = i >= stepIndex("shipped");
  return [...TRACKABLE_STATUSES.slice(i + 1), "cancelled", ...(shipped ? ["rto"] : [])];
}

// Human-facing order number derived from the serial id (no random prefix).
const ORDER_NUMBER_BASE = 1000;

export function orderNumber(id: number): number {
  return ORDER_NUMBER_BASE + id;
}

/** Parse a customer-entered order number ("1024" or "#1024") back to a db id. */
export function orderIdFromNumber(input: string | number): number | null {
  const n = Number(String(input).replace(/[^0-9]/g, ""));
  if (!Number.isFinite(n) || n <= ORDER_NUMBER_BASE) return null;
  return n - ORDER_NUMBER_BASE;
}
