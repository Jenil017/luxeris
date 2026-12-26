// Funnel event names shared by the storefront tracker and the API (client-safe).
export const ANALYTICS_EVENTS = ["product_view", "add_to_cart", "checkout_start", "order_placed"] as const;
export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number];

export interface AnalyticsEvent {
  name: AnalyticsEventName;
  sessionId: string;
  path?: string;
  slug?: string;
  value?: number;
  paymentMethod?: "cod" | "cashfree";
}
