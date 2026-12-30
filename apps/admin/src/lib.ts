// Small client helpers shared by every admin screen.

const STORE_URL = (import.meta.env.VITE_STORE_URL ?? "").replace(/\/+$/, "");

/** Seeded product images are root-relative paths on the storefront origin; uploads are absolute R2 URLs. */
export function mediaUrl(src: string | null | undefined): string {
  if (!src) return "";
  return src.startsWith("/") && !src.startsWith("//") ? `${STORE_URL}${src}` : src;
}

export const storeUrl = (path = "/") => `${STORE_URL}${path}`;

/** Query keys in one place so invalidation can never miss a cache entry. */
export const qk = {
  stats: ["stats"] as const,
  lists: (resource: string) => ["list", resource] as const,
  list: (resource: string, params: string) => ["list", resource, params] as const,
  order: (id: string) => ["order", id] as const,
  product: (id: string) => ["product", id] as const,
  settings: ["settings"] as const,
  masters: (kind: string) => ["masters", kind] as const,
};

const sameYear = (d: Date) => d.getFullYear() === new Date().getFullYear();

/** "4 Jul" this year, "4 Jul 2025" otherwise. */
export function shortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(sameYear(d) ? {} : { year: "numeric" }) });
}

/** "4 Jul 2026, 2:30 pm" */
export function dateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}

/** Local calendar day as YYYY-MM-DD (never toISOString, which shifts to UTC). */
export function isoDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");
