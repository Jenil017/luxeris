// Shipping rules — the single source of truth shared by the server-side price
// calculation (lib/pricing) and the client cart/checkout summaries. Keep this
// module free of any server-only imports so client components can use it too.
export const FREE_SHIP_THRESHOLD = 600;
export const SHIPPING_FEE = 50;

/** Shipping charge for a subtotal — free when the bag is empty or qualifies. */
export function shippingFor(subtotal: number): number {
  if (subtotal === 0) return 0;
  return subtotal >= FREE_SHIP_THRESHOLD ? 0 : SHIPPING_FEE;
}
