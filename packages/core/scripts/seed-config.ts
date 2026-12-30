/* Seed master lists and store settings with starting values. Safe to re-run:
   existing rows (same list + key) and an existing settings row are left as
   the admin edited them. Run: pnpm --filter @lux/core db:seed-config */
import { config } from "dotenv";
config({ quiet: true });

async function main() {
  const { db } = await import("../src/db/index.ts");
  const { masters, storeSettings } = await import("../src/db/schema.ts");
  const { SEED_CATEGORIES } = await import("../src/products.ts");
  const { DEFAULT_STORE } = await import("../src/store.ts");

  const rows = [
    ...Object.values(SEED_CATEGORIES).map((c, i) => ({ kind: "category", key: c.id, label: c.name, sortOrder: (i + 1) * 10, data: { blurb: c.blurb } })),
    { kind: "tax_class", key: "cosmetics-18", label: "Cosmetics & skincare 18%", sortOrder: 10, data: { hsn: "3304", gstRate: 18 } },
    { kind: "tax_class", key: "hair-18", label: "Hair care 18%", sortOrder: 20, data: { hsn: "3305", gstRate: 18 } },
    { kind: "tax_class", key: "cleaning-18", label: "Cleaning preparations 18%", sortOrder: 30, data: { hsn: "3402", gstRate: 18 } },
    { kind: "tax_class", key: "ayurvedic-12", label: "Ayurvedic preparations 12%", sortOrder: 40, data: { hsn: "3004", gstRate: 12 } },
    ...["Ordered by mistake", "Found a better price", "Delivery is too slow", "Want to change items", "Other"].map((label, i) => ({
      kind: "cancel_reason",
      key: label.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      label,
      sortOrder: (i + 1) * 10,
      data: {},
    })),
    ...["Damaged in transit", "Wrong item received", "Item missing from parcel", "Not as described", "Expired or near expiry", "Changed my mind (unopened)"].map((label, i) => ({
      kind: "return_reason",
      key: label.toLowerCase().replace(/[()]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/-+$/, ""),
      label,
      sortOrder: (i + 1) * 10,
      data: {},
    })),
  ];

  const inserted = await db.insert(masters).values(rows).onConflictDoNothing().returning({ id: masters.id });
  const settings = await db.insert(storeSettings).values({ id: 1, data: DEFAULT_STORE }).onConflictDoNothing().returning({ id: storeSettings.id });
  // One-time backfills after the D-11 schema change (both no-ops once done):
  // tax class by category, and per-variant stock (the old product-level stock
  // moves to the first variant, so the sum still matches).
  const { sql } = await import("drizzle-orm");
  await db.run(sql`update products set tax_class = case category
      when 'skincare' then 'cosmetics-18' when 'haircare' then 'hair-18'
      when 'homecare' then 'cleaning-18' when 'wellness' then 'ayurvedic-12' end
    where tax_class is null`);
  await db.run(sql`update product_variants set stock = (select products.stock from products where products.id = product_variants.product_id)
    where product_variants.id in (select min(v.id) from product_variants v group by v.product_id)
      and (select coalesce(sum(v2.stock), 0) from product_variants v2 where v2.product_id = product_variants.product_id) = 0`);

  console.log(`Master rows added: ${inserted.length} of ${rows.length}. Settings row ${settings.length ? "created" : "already there"}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
