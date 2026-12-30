// External cart store backed by localStorage. Read via useSyncExternalStore
// in the React layer — this is the idiomatic way to sync with an external
// system (avoids setState-in-effect and SSR hydration mismatches).

export interface CartLine {
  /** `${slug}__${variantId|default}` — unique per sellable SKU. */
  key: string;
  slug: string;
  name: string;
  image: string;
  variantId?: string;
  variantLabel?: string;
  price: number;
  mrp: number;
  qty: number;
  /** Stock when added; quantity steppers stop here. Absent on older carts. */
  maxQty?: number;
}

/** Highest quantity a line may hold. */
// Orders never stop at stock (D-11); 10 per line keeps a typo from ordering 99.
export const lineLimit = (line: Pick<CartLine, "maxQty">) => Math.min(line.maxQty ?? 10, 10);

// Versioned + namespaced key: bump the suffix if CartLine ever changes shape.
const STORAGE_KEY = "luxe.cart.v1";

// Stable empty reference so snapshots are referentially consistent.
const EMPTY: CartLine[] = [];

let lines: CartLine[] = EMPTY;
let initialized = false;
const listeners = new Set<() => void>();

function read(): CartLine[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as CartLine[];
    }
  } catch {
    // Corrupt or blocked storage — fall back to empty.
  }
  return EMPTY;
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  } catch {
    // Storage full or unavailable — ignore.
  }
}

function emit() {
  for (const listener of listeners) listener();
}

// Load persisted cart once, eagerly, on the client.
function init() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  lines = read();
}
init();

export function subscribeCart(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getCartSnapshot(): CartLine[] {
  return lines;
}

// During SSR / initial hydration the cart is always empty (localStorage is
// client-only). useSyncExternalStore swaps to the client snapshot post-hydration.
export function getCartServerSnapshot(): CartLine[] {
  return EMPTY;
}

export function setCart(
  next: CartLine[] | ((prev: CartLine[]) => CartLine[]),
) {
  lines = typeof next === "function" ? next(lines) : next;
  persist();
  emit();
}

/** Subscribe helper for a never-changing value (used for a hydration flag). */
export function subscribeNever() {
  return () => {};
}
