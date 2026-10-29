// Response shapes of the admin API (apps/api/src/routes/admin.ts). Dates arrive as ISO strings.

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
  toPack: {
    id: number;
    customerName: string;
    total: number;
    paymentMethod: string;
    paymentStatus: string;
    createdAt: string;
  }[];
  lowStock: { id: number; name: string; stock: number }[];
}

export interface OrderRow {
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
  price: number;
  mrp: number;
  stock: number;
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
  };
  items: { id: number; slug: string; name: string; variantLabel: string | null; price: number; qty: number }[];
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
  };
  variants: { id: number; variantKey: string; label: string; price: number; mrp: number; sortOrder: number }[];
}
