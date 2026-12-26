import { getProduct } from "./catalog";
import { couponDiscount, findCoupon } from "./coupons";
import { FREE_SHIP_THRESHOLD, SHIPPING_FEE } from "./shipping";
import { qtyBySlug } from "./stock";

export interface OrderItemInput {
  slug: string;
  variantId?: string;
  qty: number;
}

export interface PricedLine {
  slug: string;
  name: string;
  variantLabel: string | null;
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
  // Variants share their product's stock, so check the summed qty per product.
  const wanted = qtyBySlug(items);

  for (const item of items) {
    const product = await getProduct(item.slug);
    if (!product) return { error: `Unknown product: ${item.slug}` };
    const want = wanted.get(item.slug) ?? item.qty;
    const stock = product.stock ?? 0;
    if (stock < want) {
      return {
        error:
          stock <= 0
            ? `${product.name} is out of stock. Please remove it from your bag.`
            : `Only ${stock} of ${product.name} left. Please lower the quantity.`,
      };
    }
    // If a variant was requested it must actually exist — never silently fall
    // back to the base price for an unknown variantId.
    let variant;
    if (item.variantId) {
      variant = product.variants?.find((v) => v.id === item.variantId);
      if (!variant) return { error: `Unknown variant: ${item.variantId}` };
    }
    const price = variant?.price ?? product.price;
    lines.push({
      slug: product.slug,
      name: product.name,
      variantLabel: variant?.label ?? null,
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

  const baseShipping =
    subtotal === 0 ? 0 : subtotal >= FREE_SHIP_THRESHOLD ? 0 : SHIPPING_FEE;
  const shipping = shippingFree ? 0 : baseShipping;
  const total = Math.max(0, subtotal - discount) + shipping;

  return { lines, subtotal, discount, shipping, total, appliedCoupon };
}
