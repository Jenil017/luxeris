// Response shapes of the admin API (apps/api/src/routes/admin.ts). Dates arrive as ISO strings.

/** The first line of an order + how many lines it has, for "what is this order" at a glance. */
export interface FirstItem {
  firstItemName: string | null;
  firstItemImage: string | null;
  lineCount: number;
}

export interface Page<T> {
  rows: T[];
  nextCursor: number | null;
  /** Only on the first page; null after. */
  total: number | null;
}

export interface Stats {
  kpis: {
    toPack: number;
    inTransit: number;
    codPending: number;
    revenue30d: number;
    lowStock: number;
    outOfStock: number;
    newCustomers30d: number;
  };
  since: string;
  toPack: ({
    id: number;
    customerName: string;
    total: number;
    paymentMethod: string;
    paymentStatus: string;
    createdAt: string;
  } & FirstItem)[];
  lowStock: { id: number; name: string; stock: number }[];
}

export interface OrderRow extends FirstItem {
  id: number;
  customerName: string;
  email: string;
  phone: string;
  city: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  total: number;
  createdAt: string;
  itemCount: number;
}

export interface ProductRow {
  id: number;
  slug: string;
  name: string;
  category: string;
  sku: string | null;
  price: number;
  mrp: number;
  stock: number;
  weightGrams: number;
  image: string;
  active: boolean;
  featured: boolean;
  deletedAt: string | null;
  updatedAt: string | null;
}

export interface CustomerRow {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  createdAt: string;
  orderCount: number;
  spent: number;
}

export interface OrderDetail {
  order: OrderRow & {
    address: string;
    state: string;
    pincode: string;
    subtotal: number;
    discount: number;
    shipping: number;
    couponCode: string | null;
    courier: string | null;
    trackingNumber: string | null;
    gatewayPaymentId: string | null;
    shipmentId: string | null;
    labelUrl: string | null;
    pickupAt: string | null;
    shipmentStatus: string | null;
  };
  items: { id: number; slug: string; name: string; variantLabel: string | null; price: number; qty: number; image: string | null }[];
  events: { id: number; status: string; note: string | null; createdAt: string }[];
}

export interface ProductDetail {
  product: Omit<ProductRow, "updatedAt"> & {
    tagline: string;
    shortDescription: string;
    description: string[];
    highlights: string[];
    ingredients: string | null;
    howToUse: string[];
    rating: number;
    reviewCount: number;
    gallery: string[];
    badges: string[];
    taxClass: string | null;
    returnable: boolean;
    exchangeable: boolean;
    returnWindowDays: number;
  };
  variants: { id: number; variantKey: string; label: string; price: number; mrp: number; sku: string | null; stock: number; sortOrder: number }[];
}

export interface StockUnit {
  /** Variant id, or null for a single-size product. */
  id: number | null;
  label: string | null;
  sku: string | null;
  stock: number;
}

export interface StockMovement {
  id: number;
  variantId: number | null;
  change: number;
  balance: number;
  reason: string;
  orderId: number | null;
  note: string | null;
  actor: string;
  createdAt: string;
}

export interface OrderExport {
  rows: {
    id: number;
    createdAt: string;
    customerName: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    state: string;
    pincode: string;
    status: string;
    paymentMethod: string;
    paymentStatus: string;
    subtotal: number;
    discount: number;
    couponCode: string | null;
    shipping: number;
    total: number;
    courier: string | null;
    trackingNumber: string | null;
    gatewayPaymentId: string | null;
    items: string | null;
  }[];
  /** More orders matched than one export holds. */
  truncated: boolean;
}

export interface CourierQuote {
  courierId: number;
  name: string;
  rate: number;
  etaDays: number | null;
  cod: boolean;
}
