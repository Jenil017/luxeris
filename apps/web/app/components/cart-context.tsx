import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type { Product, ProductVariant } from "@lux/core/types";
import {
  getCartServerSnapshot,
  getCartSnapshot,
  setCart,
  subscribeCart,
  subscribeNever,
  lineLimit,
  type CartLine,
} from "~/lib/cart-store";
import { track } from "~/lib/track";

export type { CartLine };

interface CartContextValue {
  lines: CartLine[];
  count: number;
  subtotal: number;
  mrpTotal: number;
  hydrated: boolean;
  isOpen: boolean;
  addItem: (product: Product, variant?: ProductVariant, qty?: number) => void;
  removeItem: (key: string) => void;
  updateQty: (key: string, qty: number) => void;
  clear: () => void;
  openCart: () => void;
  closeCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

function lineKey(slug: string, variantId?: string) {
  return `${slug}__${variantId ?? "default"}`;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const lines = useSyncExternalStore(
    subscribeCart,
    getCartSnapshot,
    getCartServerSnapshot,
  );
  // false during SSR/first paint, true once mounted on the client.
  const hydrated = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
  const [isOpen, setIsOpen] = useState(false);

  const addItem = useCallback(
    (product: Product, variant?: ProductVariant, qty = 1) => {
      const key = lineKey(product.slug, variant?.id);
      setCart((prev) => {
        const existing = prev.find((l) => l.key === key);
        if (existing) {
          return prev.map((l) =>
            l.key === key ? { ...l, qty: Math.min(lineLimit(l), l.qty + qty) } : l,
          );
        }
        const next: CartLine = {
          key,
          slug: product.slug,
          name: product.name,
          image: product.image,
          variantId: variant?.id,
          variantLabel: variant?.label,
          price: variant?.price ?? product.price,
          mrp: variant?.mrp ?? product.mrp,
          maxQty: product.stock && product.stock > 0 ? product.stock : undefined,
          qty,
        };
        next.qty = Math.min(lineLimit(next), qty);
        return [...prev, next];
      });
      setIsOpen(true);
      track({
        name: "add_to_cart",
        slug: product.slug,
        value: (variant?.price ?? product.price) * qty,
      });
    },
    [],
  );

  const removeItem = useCallback((key: string) => {
    setCart((prev) => prev.filter((l) => l.key !== key));
  }, []);

  const updateQty = useCallback((key: string, qty: number) => {
    setCart((prev) =>
      qty <= 0
        ? prev.filter((l) => l.key !== key)
        : prev.map((l) => (l.key === key ? { ...l, qty: Math.min(lineLimit(l), qty) } : l)),
    );
  }, []);

  const clear = useCallback(() => setCart([]), []);
  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);

  const { count, subtotal, mrpTotal } = useMemo(() => {
    let count = 0;
    let subtotal = 0;
    let mrpTotal = 0;
    for (const l of lines) {
      count += l.qty;
      subtotal += l.price * l.qty;
      mrpTotal += l.mrp * l.qty;
    }
    return { count, subtotal, mrpTotal };
  }, [lines]);

  const value = useMemo<CartContextValue>(
    () => ({
      lines,
      count,
      subtotal,
      mrpTotal,
      hydrated,
      isOpen,
      addItem,
      removeItem,
      updateQty,
      clear,
      openCart,
      closeCart,
    }),
    [
      lines,
      count,
      subtotal,
      mrpTotal,
      hydrated,
      isOpen,
      addItem,
      removeItem,
      updateQty,
      clear,
      openCart,
      closeCart,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within a CartProvider");
  return ctx;
}
