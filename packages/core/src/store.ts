// Store settings: everything the seller edits in Admin → Settings. Client-safe
// (no db import): the storefront, admin and API all read the same shape. The
// server-side reader lives in `settings.ts`.

export interface StoreSettings {
  /** Legal business name, as on the GST registration. Printed on invoices. */
  legalName: string;
  /** Empty = not GST-registered: invoices print as a Bill of Supply without tax lines. */
  gstin: string;
  address: string;
  city: string;
  /** One of INDIAN_STATES. Decides CGST+SGST (same state) or IGST on invoices. */
  state: string;
  pincode: string;
  /** Public support email; empty hides it everywhere. */
  email: string;
  /** WhatsApp number, digits only, country code first (e.g. 9198…). */
  whatsapp: string;
  /** Grievance officer (Consumer Protection (E-Commerce) Rules, 2020). */
  grievanceName: string;
  grievanceEmail: string;
  grievancePhone: string;
  /** Flat shipping fee in INR, charged below the free-shipping threshold. */
  shippingFee: number;
  freeShipThreshold: number;
  codEnabled: boolean;
  /** Largest order total allowed on cash on delivery; 0 = no limit. */
  codMaxAmount: number;
  /** Turn COD off for a customer after this many returned parcels; 0 = never. */
  codRtoBlockAfter: number;
  /** Stock alert levels: "low" at or below the first, "critical" at or below the second. */
  lowStockAt: number;
  criticalStockAt: number;
  /** Invoice number prefix, e.g. "LUX" → LUX/26-27/0001. */
  invoicePrefix: string;
}

export const DEFAULT_STORE: StoreSettings = {
  legalName: "Radhe Online",
  gstin: "",
  address: "89 Mahadevnagar, behind Toyota showroom, Akhlol Jakat Naka",
  city: "Bhavnagar",
  state: "Gujarat",
  pincode: "364004",
  email: "luxeris.help@gmail.com",
  whatsapp: "917046245404",
  grievanceName: "",
  grievanceEmail: "",
  grievancePhone: "",
  shippingFee: 50,
  freeShipThreshold: 600,
  codEnabled: true,
  codMaxAmount: 5000,
  codRtoBlockAfter: 2,
  lowStockAt: 10,
  criticalStockAt: 5,
  invoicePrefix: "LUX",
};

/** State name → GST state code (place of supply on invoices). */
export const INDIAN_STATES: Record<string, string> = {
  "Andaman and Nicobar Islands": "35",
  "Andhra Pradesh": "37",
  "Arunachal Pradesh": "12",
  Assam: "18",
  Bihar: "10",
  Chandigarh: "04",
  Chhattisgarh: "22",
  "Dadra and Nagar Haveli and Daman and Diu": "26",
  Delhi: "07",
  Goa: "30",
  Gujarat: "24",
  Haryana: "06",
  "Himachal Pradesh": "02",
  "Jammu and Kashmir": "01",
  Jharkhand: "20",
  Karnataka: "29",
  Kerala: "32",
  Ladakh: "38",
  Lakshadweep: "31",
  "Madhya Pradesh": "23",
  Maharashtra: "27",
  Manipur: "14",
  Meghalaya: "17",
  Mizoram: "15",
  Nagaland: "13",
  Odisha: "21",
  Puducherry: "34",
  Punjab: "03",
  Rajasthan: "08",
  Sikkim: "11",
  "Tamil Nadu": "33",
  Telangana: "36",
  Tripura: "16",
  "Uttar Pradesh": "09",
  Uttarakhand: "05",
  "West Bengal": "19",
};
export const STATE_NAMES = Object.keys(INDIAN_STATES);

/** Shipping charge for a subtotal: free when the bag is empty or qualifies. */
export function shippingFor(subtotal: number, s: Pick<StoreSettings, "shippingFee" | "freeShipThreshold">): number {
  if (subtotal === 0) return 0;
  return subtotal >= s.freeShipThreshold ? 0 : s.shippingFee;
}

/** COD's largest order total (0 = no limit). */
export const codWithinLimit = (total: number, s: Pick<StoreSettings, "codMaxAmount">) => !s.codMaxAmount || total <= s.codMaxAmount;

/** A real WhatsApp number: at least 10 digits and not an all-zeros placeholder. */
export const hasWhatsapp = (n: string) => n.length >= 10 && !/^0+$/.test(n.replace(/^91/, ""));

/** wa.me link, optionally with a prefilled message. */
export const whatsappLink = (n: string, text?: string) =>
  `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

/** "+91 98765 43210" for an Indian number, "+<digits>" otherwise; "" when unset. */
export function phoneDisplay(n: string): string {
  if (!hasWhatsapp(n)) return "";
  if (n.startsWith("91") && n.length === 12) return `+91 ${n.slice(2, 7)} ${n.slice(7)}`;
  return `+${n}`;
}

/** "Bhavnagar, Gujarat" */
export const storeLocation = (s: Pick<StoreSettings, "city" | "state">) => [s.city, s.state].filter(Boolean).join(", ");
