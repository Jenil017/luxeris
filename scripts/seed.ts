/* Seed the database with the initial product catalog. Run: npm run db:seed */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

async function main() {
  // Dynamic imports so dotenv loads before the db client is constructed.
  const { db } = await import("../src/lib/db/index.ts");
  const { products, productVariants } = await import("../src/lib/db/schema.ts");
  const { SEED_PRODUCTS } = await import("../src/lib/products.ts");

  let seeded = 0;
  for (const p of SEED_PRODUCTS) {
    const [row] = await db
      .insert(products)
      .values({
        slug: p.slug,
        name: p.name,
        category: p.category,
        tagline: p.tagline,
        shortDescription: p.shortDescription,
        description: p.description,
        highlights: p.highlights,
        ingredients: p.ingredients ?? null,
        howToUse: p.howToUse ?? [],
        price: p.price,
        mrp: p.mrp,
        rating: p.rating,
        reviewCount: p.reviewCount,
        stock: p.stock ?? 0,
        image: p.image,
        gallery: p.gallery ?? [],
        badges: p.badges ?? [],
        featured: p.featured ?? false,
      })
      .onConflictDoNothing({ target: products.slug })
      .returning({ id: products.id });

    if (row && p.variants?.length) {
      await db.insert(productVariants).values(
        p.variants.map((v, i) => ({
          productId: row.id,
          variantKey: v.id,
          label: v.label,
          price: v.price,
          mrp: v.mrp,
          sortOrder: i,
        })),
      );
    }
    if (row) seeded++;
  }

  console.log(`Seeded ${seeded} products.`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
