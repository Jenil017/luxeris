// Simple client-side coupon codes. For real promotions you'd validate these
// server-side at order creation, but this is enough to launch with.

export interface Coupon {
  code: string;
  type: "percent" | "flat" | "shipping";
  value: number; // percent (0-100) or flat ₹ amount; ignored for "shipping"
  label: string;
  minSubtotal?: number;
}

export const COUPONS: Coupon[] = [
  { code: "WELCOME10", type: "percent", value: 10, label: "10% off your order" },
  {
    code: "LUXE15",
    type: "percent",
    value: 15,
    label: "15% off orders over ₹1,000",
    minSubtotal: 1000,
  },
  { code: "FREESHIP", type: "shipping", value: 0, label: "Free shipping" },
];

export function findCoupon(code: string): Coupon | undefined {
  const normalized = code.trim().toUpperCase();
  return COUPONS.find((c) => c.code === normalized);
}

/** Discount amount in ₹ for a given subtotal (0 for shipping-type coupons). */
export function couponDiscount(coupon: Coupon, subtotal: number): number {
  if (coupon.type === "percent") return Math.round((subtotal * coupon.value) / 100);
  if (coupon.type === "flat") return Math.min(coupon.value, subtotal);
  return 0;
}
