import type { CategoryId, CategoryMeta, Product } from "./types";

/* ------------------------------------------------------------------ *
 * SOURCE LISTINGS (provided by the seller) — verify the mapping below
 * and edit freely. Every product keeps its marketplace links so the
 * storefront can show "Also available on" trust badges.
 *
 * Flipkart:
 *  - Luxeris Pomegranate Night Cream (Retinol+Bakuchiol)
 *      https://www.flipkart.com/luxeris-pomegranate-night-cream-retinol-bakuchiol/p/itm838d34eb66b85?pid=KMTHHRCHEQBNNXCH
 *  - Luxeris Pomegranate Night Cream
 *      https://www.flipkart.com/luxeris-pomegranate-night-cream/p/itmd3464934a5da4?pid=MSCHMGWYS4VXJDUJ
 *  - Rosevex Rosemary Hair Growth Shampoo (Pack of 2)
 *      https://www.flipkart.com/rosevex-organic-rosemary-hair-growth-shampoo-natural-thickening-strengthening-pack-2/p/itmdfe4c359a252e?pid=SMPHKS8HQTUZQKDP
 *  - Rosevex Rosemary Hair Growth Shampoo (Pack of 1)
 *      https://www.flipkart.com/rosevex-organic-rosemary-hair-growth-shampoo-natural-thickening-strengthening-pack-1/p/itma1eeafd3bfd6c?pid=SMPHKS8H2HRRXEMP
 *  - Rosevex Pomegranate Night Cream 50g (Pack of 1)
 *      https://www.flipkart.com/rosevex-pomegranate-night-cream-1-retinol-bakuchiol-hydrating-face-50g-pack-1/p/itm23ae89c60da2c?pid=MSCHKMNQPNQ5C9ZR
 *  - Rosevex Pomegranate Night Cream 100g (Pack of 2)
 *      https://www.flipkart.com/rosevex-pomegranate-night-cream-1-retinol-bakuchiol-hydrating-face-100g-pack-2/p/itm3a368981f4e01?pid=MSCHMGXA5ZNFVPRZ
 *  - Rosevex Magic Bubble Drain & Toilet Cleaner Tablets
 *      https://www.flipkart.com/rosevex-magic-bubble-drain-toilet-cleaner-tablets-dual-action-lemon-deep-clean-block/p/itmb7b6a62b98fb8?pid=TCNHK896ZSFCWUZY
 *
 * Amazon.in:
 *  - B0GKP8WSJ4, B0GNMKXXN1, B0GL88KN4K  (Luxeris listings)
 *  - B0GN8S8ZVZ, B0GL1SGP7H, B0GWJFDJXL  (Rosevex listings)
 * ------------------------------------------------------------------ */


// Starting categories for `db:seed-config` only. The live list is the
// `category` master (getCategories in settings.ts).
export const SEED_CATEGORIES: Record<CategoryId, CategoryMeta> = {
  skincare: {
    id: "skincare",
    name: "Skincare",
    blurb: "Pomegranate night creams made with retinol and bakuchiol.",
  },
  haircare: {
    id: "haircare",
    name: "Haircare",
    blurb: "Rosemary shampoo for everyday washing.",
  },
  homecare: {
    id: "homecare",
    name: "Home Care",
    blurb: "Cleaning tablets and powder for toilets and drains.",
  },
  wellness: {
    id: "wellness",
    name: "Wellness",
    blurb: "Everyday self-care essentials.",
  },
};

export const SEED_PRODUCTS: Product[] = [
  {
    slug: "pomegranate-night-cream-retinol-bakuchiol",
    name: "Pomegranate Night Cream — Retinol + Bakuchiol",
    category: "skincare",
    tagline: "Overnight renewal, without the irritation.",
    shortDescription:
      "A rich overnight treatment that pairs encapsulated retinol with gentle bakuchiol and antioxidant pomegranate to smooth, firm and renew while you sleep.",
    description: [
      "Wake to visibly smoother, more even skin. Our flagship night cream couples encapsulated retinol — for measured, steady release — with bakuchiol, a plant-derived retinol companion that calms rather than sensitises.",
      "Cold-pressed pomegranate seed oil floods skin with antioxidants and omega-5, helping defend against the daily stresses that age skin, while a humectant-rich base seals in moisture overnight.",
    ],
    highlights: [
      "Encapsulated retinol + bakuchiol for renewal with less irritation",
      "Pomegranate seed oil rich in antioxidants & omega-5",
      "Visibly firmer, smoother skin with regular use",
      "Fragrance considerate — suitable for most skin types",
    ],
    ingredients:
      "Aqua, Glycerin, Punica Granatum (Pomegranate) Seed Oil, Retinol (encapsulated), Bakuchiol, Niacinamide, Squalane, Tocopherol, Sodium Hyaluronate.",
    howToUse: [
      "Use at night, after cleansing and toning.",
      "Warm a pea-sized amount and press gently over face and neck.",
      "Start 3 nights a week, building up as skin adjusts.",
      "Always follow with SPF in the morning.",
    ],
    price: 699,
    mrp: 1299,
    rating: 0,
    reviewCount: 0,
    stock: 32,
    image: "/products/pomegranate-night-cream-retinol-bakuchiol/1.jpg",
    gallery: [
      "/products/pomegranate-night-cream-retinol-bakuchiol/1.jpg",
      "/products/pomegranate-night-cream-retinol-bakuchiol/2.jpg",
      "/products/pomegranate-night-cream-retinol-bakuchiol/3.jpg",
      "/products/pomegranate-night-cream-retinol-bakuchiol/4.jpg",
      "/products/pomegranate-night-cream-retinol-bakuchiol/5.jpg",
    ],
    featured: true,
  },
  {
    slug: "pomegranate-night-cream-classic",
    name: "Pomegranate Night Cream — Classic",
    category: "skincare",
    tagline: "Deep overnight nourishment.",
    shortDescription:
      "A nourishing, antioxidant-rich night cream built around cold-pressed pomegranate — for soft, replenished, well-rested skin every morning.",
    description: [
      "The everyday hero. A comforting, antioxidant-rich moisturiser that works overnight to replenish moisture and support skin's natural repair cycle — without actives that need easing into.",
      "Cold-pressed pomegranate seed oil, glycerin and squalane leave skin cushioned and dewy by morning. Ideal as a first step into a considered nighttime routine.",
    ],
    highlights: [
      "Antioxidant-rich pomegranate seed oil",
      "Deeply hydrating, non-greasy finish",
      "Gentle enough for nightly use",
      "A great entry into a nighttime ritual",
    ],
    ingredients:
      "Aqua, Glycerin, Punica Granatum (Pomegranate) Seed Oil, Squalane, Cetearyl Alcohol, Glyceryl Stearate, Tocopherol, Sodium Hyaluronate.",
    howToUse: [
      "Cleanse and tone.",
      "Massage a pea-sized amount over face and neck nightly.",
      "Follow with SPF each morning.",
    ],
    price: 549,
    mrp: 999,
    rating: 0,
    reviewCount: 0,
    stock: 45,
    image: "/products/pomegranate-night-cream-classic/1.jpg",
    gallery: [
      "/products/pomegranate-night-cream-classic/1.jpg",
      "/products/pomegranate-night-cream-classic/2.jpg",
      "/products/pomegranate-night-cream-classic/3.jpg",
      "/products/pomegranate-night-cream-classic/4.jpg",
      "/products/pomegranate-night-cream-classic/5.jpg",
    ],
  },
  {
    slug: "pomegranate-youth-renewal-night-cream",
    name: "Pomegranate Youth Renewal Night Cream — 1% Retinol + Bakuchiol",
    category: "skincare",
    tagline: "Hydrating overnight renewal for face.",
    shortDescription:
      "A hydrating night cream with 1% retinol and bakuchiol in a pomegranate base — to renew, plump and smooth. Available in 50g and 100g (value pack of 2).",
    description: [
      "A botanical take on overnight renewal. 1% retinol works alongside bakuchiol and pomegranate to refine texture and boost radiance, while a deeply hydrating base keeps skin comfortable.",
      "Choose a single 50g jar to begin, or the 100g value pack of two to keep your ritual going.",
    ],
    highlights: [
      "1% retinol + bakuchiol for visible renewal",
      "Hydrating pomegranate base",
      "Smooths texture & boosts radiance overnight",
      "Available as 50g or value pack of 2 (100g total)",
    ],
    ingredients:
      "Aqua, Glycerin, Punica Granatum (Pomegranate) Seed Oil, Retinol, Bakuchiol, Niacinamide, Squalane, Panthenol, Tocopherol.",
    howToUse: [
      "Apply at night to clean, dry skin.",
      "Use a pea-sized amount across face and neck.",
      "Begin every other night; always wear SPF by day.",
    ],
    price: 599,
    mrp: 1199,
    rating: 0,
    reviewCount: 0,
    stock: 7,
    image: "/products/pomegranate-youth-renewal-night-cream/1.jpg",
    gallery: [
      "/products/pomegranate-youth-renewal-night-cream/1.jpg",
      "/products/pomegranate-youth-renewal-night-cream/2.jpg",
    ],
    badges: ["New"],
    featured: true,
    variants: [
      { id: "50g", label: "50g · Single", price: 599, mrp: 1199 },
      { id: "100g-pack2", label: "100g · Value Pack of 2", price: 999, mrp: 1999 },
    ],
  },
  {
    slug: "rosemary-hair-growth-shampoo",
    name: "Organic Rosemary Hair Growth Shampoo",
    category: "haircare",
    tagline: "Thicker, stronger, fuller-looking hair.",
    shortDescription:
      "A sulphate-considerate rosemary shampoo that cleanses while supporting thickness and strength. Available single or as a value pack of 2.",
    description: [
      "Rosemary has long been a favourite for scalp vitality. This gentle, naturally-derived shampoo cleanses without stripping, helping hair feel thicker, stronger and more resilient over time.",
      "Free from harsh sulphates and loaded with botanical extracts — a simple swap for an everyday wash that works harder. Stock up with the value pack of two.",
    ],
    highlights: [
      "Rosemary extract to support thickness & strength",
      "Gentle, sulphate-considerate cleanse",
      "Naturally-derived, everyday formula",
      "Available single or value pack of 2",
    ],
    ingredients:
      "Aqua, Rosmarinus Officinalis (Rosemary) Leaf Extract, Cocamidopropyl Betaine, Coco-Glucoside, Glycerin, Panthenol, Biotin, Citric Acid.",
    howToUse: [
      "Massage into wet hair and scalp; lather gently.",
      "Leave for 1–2 minutes, then rinse thoroughly.",
      "Use 3–4 times a week for best results.",
    ],
    price: 449,
    mrp: 899,
    rating: 0,
    reviewCount: 0,
    stock: 64,
    image: "/products/rosemary-hair-growth-shampoo/1.jpg",
    gallery: [
      "/products/rosemary-hair-growth-shampoo/1.jpg",
      "/products/rosemary-hair-growth-shampoo/2.jpg",
      "/products/rosemary-hair-growth-shampoo/3.jpg",
      "/products/rosemary-hair-growth-shampoo/4.jpg",
      "/products/rosemary-hair-growth-shampoo/5.jpg",
    ],
    featured: true,
    variants: [
      { id: "pack1", label: "Pack of 1", price: 449, mrp: 899 },
      { id: "pack2", label: "Value Pack of 2", price: 799, mrp: 1598 },
    ],
  },
  {
    slug: "magic-bubble-drain-toilet-cleaner-tablets",
    name: "Magic Bubble Drain & Toilet Cleaner Tablets",
    category: "homecare",
    tagline: "Dual-action, deep-clean, lemon-fresh.",
    shortDescription:
      "Drop-in foaming tablets that bubble away grime and odour from drains and toilets — dual-action deep clean with a fresh lemon finish.",
    description: [
      "The effortless clean. Just drop a tablet in, let it fizz, and watch it foam through grime, build-up and odour in drains and toilet bowls alike.",
      "Dual-action cleaning power with a bright lemon scent — no scrubbing, no fuss. Keep a pack on hand for a fresher bathroom and free-flowing drains.",
    ],
    highlights: [
      "Dual-action: drains and toilets",
      "Foaming deep-clean — no scrubbing",
      "Cuts through grime, build-up & odour",
      "Fresh lemon finish",
    ],
    ingredients:
      "Sodium Bicarbonate, Sodium Percarbonate, Citric Acid, Sodium Carbonate, Surfactants, Lemon Fragrance.",
    howToUse: [
      "Drop one tablet into the drain or toilet bowl.",
      "Let it foam for 10–15 minutes.",
      "Flush or rinse with water. Repeat weekly to maintain.",
    ],
    price: 299,
    mrp: 599,
    rating: 0,
    reviewCount: 0,
    stock: 150,
    image: "/products/magic-bubble-drain-toilet-cleaner-tablets/1.jpg",
    gallery: [
      "/products/magic-bubble-drain-toilet-cleaner-tablets/1.jpg",
      "/products/magic-bubble-drain-toilet-cleaner-tablets/2.jpg",
      "/products/magic-bubble-drain-toilet-cleaner-tablets/3.jpg",
      "/products/magic-bubble-drain-toilet-cleaner-tablets/4.jpg",
      "/products/magic-bubble-drain-toilet-cleaner-tablets/5.jpg",
    ],
  },
  {
    slug: "active-oxygen-toilet-cleaner-powder",
    name: "Active Oxygen Toilet Cleaner Powder",
    category: "homecare",
    tagline: "Powerful oxygen-action deep clean.",
    shortDescription:
      "An active-oxygen cleaning powder that lifts tough stains, limescale and odour from toilets — for a deep, hygienic clean with minimal scrubbing.",
    description: [
      "Sprinkle, wait, and let active oxygen do the work. This powder foams on contact to break down stubborn stains, mineral build-up and odour at the source.",
      "A fuss-free way to keep toilets fresh and hygienic between deep cleans.",
    ],
    highlights: [
      "Active-oxygen deep cleaning",
      "Lifts tough stains, limescale & odour",
      "Minimal scrubbing required",
      "Fresh, hygienic finish",
    ],
    ingredients:
      "Sodium Percarbonate, Sodium Carbonate, Surfactants, Citric Acid, Fragrance.",
    howToUse: [
      "Sprinkle the powder around the bowl.",
      "Leave for 10–15 minutes to let the oxygen action work.",
      "Brush lightly and flush. Repeat weekly.",
    ],
    price: 249,
    mrp: 499,
    rating: 0,
    reviewCount: 0,
    stock: 80,
    image: "/products/active-oxygen-toilet-cleaner/1.jpg",
    gallery: [
      "/products/active-oxygen-toilet-cleaner/1.jpg",
      "/products/active-oxygen-toilet-cleaner/2.jpg",
      "/products/active-oxygen-toilet-cleaner/3.jpg",
      "/products/active-oxygen-toilet-cleaner/4.jpg",
    ],
  },
  {
    slug: "toilet-bubble-cleaner-tablets",
    name: "Toilet Bubble Cleaner Tablets",
    category: "homecare",
    tagline: "Foaming bowl cleaner, long-lasting freshness.",
    shortDescription:
      "Drop-in foaming tablets that bubble away stains and build-up from the toilet bowl, leaving long-lasting freshness with a nature-active formula.",
    description: [
      "Effortless toilet care. Drop a tablet in, let it foam, and watch it cut through stains and grime for a brighter, fresher bowl.",
      "A long-lasting, low-effort way to keep your toilet clean between deep cleans.",
    ],
    highlights: [
      "Foaming, no-scrub bowl clean",
      "Removes stains & build-up",
      "Long-lasting freshness",
      "Nature-active formula",
    ],
    ingredients:
      "Sodium Bicarbonate, Sodium Percarbonate, Citric Acid, Surfactants, Fragrance.",
    howToUse: [
      "Drop one tablet into the toilet bowl.",
      "Let it foam for 10–15 minutes.",
      "Brush lightly if needed and flush. Repeat weekly.",
    ],
    price: 279,
    mrp: 549,
    rating: 0,
    reviewCount: 0,
    stock: 90,
    image: "/products/toilet-bubble-cleaner-tablets/4.jpg",
    gallery: [
      "/products/toilet-bubble-cleaner-tablets/4.jpg",
      "/products/toilet-bubble-cleaner-tablets/1.jpg",
      "/products/toilet-bubble-cleaner-tablets/2.jpg",
      "/products/toilet-bubble-cleaner-tablets/3.jpg",
    ],
  },
  {
    slug: "tinnitus-relief-ear-drops",
    name: "Tinnitus Relief Ear Drops",
    category: "wellness",
    tagline: "Herbal support for ringing & ear discomfort.",
    shortDescription:
      "Herbal ear drops formulated to soothe ringing, buzzing and ear discomfort — gentle, everyday hearing-comfort support. 60ml.",
    description: [
      "A herbal ear-care formula designed to soothe ringing, buzzing and general ear discomfort with gentle, plant-derived ingredients.",
      "An easy-to-use dropper makes it simple to add to your daily self-care routine.",
    ],
    highlights: [
      "Soothes ringing, buzzing & discomfort",
      "Herbal, plant-derived formula",
      "Easy-to-use dropper",
      "Generous 60ml bottle",
    ],
    ingredients:
      "Herbal Oil Blend, Botanical Extracts. (See pack for full ingredient list.)",
    howToUse: [
      "Tilt your head and apply 2–3 drops into the ear.",
      "Stay still for a minute to let it settle.",
      "Use once or twice daily, or as directed.",
    ],
    price: 399,
    mrp: 799,
    rating: 0,
    reviewCount: 0,
    stock: 60,
    image: "/products/tinnitus-relief-ear-drops/1.jpg",
    gallery: [
      "/products/tinnitus-relief-ear-drops/1.jpg",
      "/products/tinnitus-relief-ear-drops/2.jpg",
      "/products/tinnitus-relief-ear-drops/3.jpg",
      "/products/tinnitus-relief-ear-drops/4.jpg",
    ],
  },
];

