// Server-only readers for admin-managed configuration (store settings and
// master lists). Cached per isolate for a short time: every storefront request
// needs them, and an admin edit showing up within CACHE_MS is fine.
// ponytail: per-isolate TTL cache; move to KV/Cache API if edits must show instantly everywhere.
import { and, asc, eq } from "drizzle-orm";
import { db } from "./db";
import { masters, storeSettings } from "./db/schema";
import { DEFAULT_STORE, type StoreSettings } from "./store";
import { dataText, type MasterKind, type MasterRow } from "./masters";
import type { CategoryMeta } from "./types";

const CACHE_MS = 30_000;
let storeCache: { at: number; value: StoreSettings } | null = null;
const masterCache = new Map<MasterKind, { at: number; rows: MasterRow[] }>();

export async function getStore(): Promise<StoreSettings> {
  if (storeCache && Date.now() - storeCache.at < CACHE_MS) return storeCache.value;
  const [row] = await db.select({ data: storeSettings.data }).from(storeSettings).where(eq(storeSettings.id, 1)).limit(1);
  const value: StoreSettings = { ...DEFAULT_STORE, ...(row?.data ?? {}) };
  storeCache = { at: Date.now(), value };
  return value;
}

/** Upsert the settings row; returns the statement so it can share a batch with its audit row. */
export function saveStoreStatement(value: StoreSettings) {
  storeCache = null;
  return db
    .insert(storeSettings)
    .values({ id: 1, data: value, updatedAt: new Date() })
    .onConflictDoUpdate({ target: storeSettings.id, set: { data: value, updatedAt: new Date() } });
}

const masterColumns = {
  id: masters.id,
  kind: masters.kind,
  key: masters.key,
  label: masters.label,
  sortOrder: masters.sortOrder,
  active: masters.active,
  data: masters.data,
};

/** Every row of a list (admin), sorted. */
export async function listMasters(kind: MasterKind): Promise<MasterRow[]> {
  const rows = await db
    .select(masterColumns)
    .from(masters)
    .where(eq(masters.kind, kind))
    .orderBy(asc(masters.sortOrder), asc(masters.label));
  return rows as MasterRow[];
}

/** Active rows only (storefront, dropdowns), cached. */
export async function getMasters(kind: MasterKind): Promise<MasterRow[]> {
  const hit = masterCache.get(kind);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.rows;
  const rows = (await db
    .select(masterColumns)
    .from(masters)
    .where(and(eq(masters.kind, kind), eq(masters.active, true)))
    .orderBy(asc(masters.sortOrder), asc(masters.label))) as MasterRow[];
  masterCache.set(kind, { at: Date.now(), rows });
  return rows;
}

export const clearMasterCache = (kind: MasterKind) => masterCache.delete(kind);

/** Active categories in display order (storefront nav, shop, home tiles). */
export async function getCategories(): Promise<CategoryMeta[]> {
  return (await getMasters("category")).map((r) => ({ id: r.key, name: r.label, blurb: dataText(r, "blurb"), image: dataText(r, "image") }));
}
