import { getProduct } from "./catalog";
import { couponDiscount, findCoupon } from "./coupons";
import { getStore } from "./settings";
import { shippingFor } from "./store";

export interface OrderItemInput {
  slug: string;
  variantId?: string;
  qty: number;
}

export interface PricedLine {
  slug: string;
  name: string;
  variantLabel: string | null;
  /** The variant whose stock the line draws from; null for a single-size product. */
  variantKey: string | null;
  price: number;
  qty: number;
}

export type PricedOrder =
  | { error: string }
  | {
      lines: PricedLine[];
      subtotal: number;
      discount: number;
      shipping: number;
      total: number;
      appliedCoupon: string | null;
    };

/**
 * Authoritative price calculation — always run on the server from the catalog.
 * Never trust amounts coming from the client.
 */
export async function priceOrder(
  items: OrderItemInput[],
  couponCode?: string,
): Promise<PricedOrder> {
  const lines: PricedLine[] = [];
  let subtotal = 0;
  for (const item of items) {
    const product = await getProduct(item.slug);
    if (!product) return { error: `Unknown product: ${item.slug}` };
    // Stock never blocks an order (D-11): the seller restocks within days.
    // If a variant was requested it must actually exist — never silently fall
    // back to the base price for an unknown variantId.
    let variant;
    if (item.variantId) {
      variant = product.variants?.find((v) => v.id === item.variantId);
      if (!variant) return { error: `Unknown variant: ${item.variantId}` };
    } else if (product.variants?.length) {
      // A product sold in sizes always draws from one size's stock.
      variant = product.variants[0];
    }
    const price = variant?.price ?? product.price;
    lines.push({
      slug: product.slug,
      name: product.name,
      variantLabel: variant?.label ?? null,
      variantKey: variant?.id ?? null,
      price,
      qty: item.qty,
    });
    subtotal += price * item.qty;
  }

  let discount = 0;
  let appliedCoupon: string | null = null;
  let shippingFree = false;
  if (couponCode) {
    const coupon = findCoupon(couponCode);
    if (coupon && (!coupon.minSubtotal || subtotal >= coupon.minSubtotal)) {
      discount = couponDiscount(coupon, subtotal);
      appliedCoupon = coupon.code;
      shippingFree = coupon.type === "shipping";
    }
  }

  const shipping = shippingFree ? 0 : shippingFor(subtotal, await getStore());
  const total = Math.max(0, subtotal - discount) + shipping;

  return { lines, subtotal, discount, shipping, total, appliedCoupon };
}
