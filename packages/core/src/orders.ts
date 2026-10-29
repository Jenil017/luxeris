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
  | "cancelled";

export const TRACKABLE_STATUSES = FULFILLMENT_STEPS.map((s) => s.key);
export const ALL_STATUSES: string[] = [...TRACKABLE_STATUSES, "cancelled"];

export const STATUS_LABEL: Record<string, string> = {
  ...Object.fromEntries(FULFILLMENT_STEPS.map((s) => [s.key, s.label])),
  cancelled: "Cancelled",
};

/** Index of a status within the linear tracker (-1 if not trackable). */
export function stepIndex(status: string): number {
  return TRACKABLE_STATUSES.indexOf(
    status as (typeof TRACKABLE_STATUSES)[number],
  );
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
