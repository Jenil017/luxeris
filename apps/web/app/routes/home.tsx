import { Link } from "react-router";
import { responsive } from "~/lib/image";
import type { Route } from "./+types/home";
import { getAllProducts } from "@lux/core/catalog";
import { CATEGORIES } from "@lux/core/products";
import { formatINR } from "@lux/core/format";
import { latestReviews, reviewMonth } from "@lux/core/reviews";
import { GENERAL_FAQS } from "@lux/core/faqs";
import { FREE_SHIP_THRESHOLD } from "@lux/core/shipping";
import { SITE, whatsappConfigured, whatsappDisplay } from "@lux/core/site";
import type { CategoryId } from "@lux/core/types";
import { faqLd } from "~/lib/seo";
import { pageMeta } from "~/lib/meta";
import ProductCard from "~/components/product-card";
import Stars from "~/components/stars";
import FaqList from "~/components/faq";
import JsonLd from "~/components/json-ld";
import HeroSeeds from "~/components/hero-seeds";
import { ArrowRightIcon, WhatsAppIcon } from "@lux/ui/icons";

const HERO_SLUG = "pomegranate-night-cream-retinol-bakuchiol";
const CATEGORY_ORDER: CategoryId[] = ["skincare", "haircare", "homecare", "wellness"];

export async function loader() {
  const all = await getAllProducts();
  const hero = all.find((p) => p.slug === HERO_SLUG) ?? all[0];
  // Featured first, topped up from the rest so the row is always full.
  const featured = [...all.filter((p) => p.featured), ...all.filter((p) => !p.featured)].slice(0, 4);
  const categories = CATEGORY_ORDER.map((id) => {
    const items = all.filter((p) => p.category === id);
    return { id, count: items.length, image: items[0]?.image };
  }).filter((c) => c.count > 0);
  const names = new Map(all.map((p) => [p.slug, p.name]));
  const reviews = latestReviews(3).map((r) => ({ ...r, productName: names.get(r.slug) }));
  return { hero, featured, categories, reviews, total: all.length };
}

export const meta: Route.MetaFunction = () => pageMeta({ path: "/" });

const INGREDIENTS = [
  {
    name: "Pomegranate seed oil",
    inci: "Punica granatum seed oil",
    body: "Cold-pressed from the seeds. Naturally rich in punicic acid, an omega-5 fatty acid.",
  },
  {
    name: "Retinol",
    inci: "Encapsulated",
    body: "A form of vitamin A, held in capsules so it releases slowly through the night.",
  },
  {
    name: "Bakuchiol",
    inci: "From babchi seeds",
    body: "A plant-derived ingredient used alongside retinol in gentler night formulas.",
  },
  {
    name: "Niacinamide + squalane",
    inci: "Vitamin B3, light oil",
    body: "Niacinamide supports the skin barrier; squalane holds moisture in overnight.",
  },
];

const PROMISES = [
  { title: "Cash on Delivery", body: "Pay when it reaches your door." },
  { title: "Delivered in 3–7 days", body: `Free on orders over ${formatINR(FREE_SHIP_THRESHOLD)}.` },
  { title: "7-day returns", body: "On unopened packs." },
  { title: "Secure payments", body: "UPI, cards and net banking via Cashfree." },
];

export default function HomePage({ loaderData }: Route.ComponentProps) {
  const { hero, featured, categories, reviews, total } = loaderData;

  return (
    <>
      <JsonLd data={faqLd(GENERAL_FAQS)} />

      {/* ------------------------------------------------------------ HERO */}
      <section className="relative isolate overflow-hidden">
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[radial-gradient(60%_55%_at_75%_40%,var(--color-sage),transparent_70%)]"
        />
        <HeroSeeds className="absolute inset-0 -z-10" />

        <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 pb-14 pt-8 sm:px-6 md:min-h-[min(84svh,52rem)] md:grid-cols-[1.05fr_1fr] md:gap-12 md:py-16">
          <div>
            <h1 className="animate-rise text-hero text-ink">
              The pomegranate <span className="text-primary">night cream.</span>
            </h1>
            <p
              className="animate-rise mt-5 max-w-[34ch] text-lg leading-relaxed text-muted sm:text-xl"
              style={{ animationDelay: "0.12s" }}
            >
              Retinol and bakuchiol in a pomegranate seed oil base. Our own label, sent from
              Bhavnagar to anywhere in India.
            </p>
            {hero ? (
              <div
                className="animate-rise mt-8 flex flex-wrap items-center gap-3"
                style={{ animationDelay: "0.22s" }}
              >
                <Link
                  to={`/products/${hero.slug}`}
                  viewTransition
                  className="group inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-7 text-sm font-medium text-cream transition-colors duration-300 hover:bg-primary-dark"
                >
                  Shop the night cream · {formatINR(hero.price)}
                  <ArrowRightIcon
                    size={18}
                    className="transition-transform duration-300 group-hover:translate-x-1"
                  />
                </Link>
                <Link
                  to="/shop"
                  viewTransition
                  className="inline-flex min-h-12 items-center rounded-full px-1 text-sm font-medium text-ink underline decoration-ink/25 sm:px-5 underline-offset-4 transition-colors hover:decoration-primary"
                >
                  See all {total} products
                </Link>
              </div>
            ) : null}
          </div>

          {hero ? (
            <Link
              to={`/products/${hero.slug}`}
              viewTransition
              className="group relative mx-auto block w-full max-w-[34rem]"
            >
              <div className="animate-unveil relative aspect-square overflow-hidden rounded-[1.75rem] bg-cream-dark shadow-lift">
                <img
                  src={hero.image}
                  {...responsive(hero.image, "(min-width: 1024px) 34rem, 92vw")}
                  alt={`${hero.name} jars on a pale grey surface`}
                  width={1000}
                  height={1000}
                  fetchPriority="high"
                  decoding="async"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1.4s] ease-[var(--ease-out-expo)] group-hover:scale-[1.03]"
                />
              </div>
              <div
                className="animate-rise absolute -bottom-5 left-4 right-4 flex items-center justify-between gap-4 rounded-2xl bg-cream/95 px-5 py-4 shadow-soft backdrop-blur sm:left-6 sm:right-auto sm:min-w-72"
                style={{ animationDelay: "0.6s" }}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{hero.name}</p>
                  <p className="text-sm tabular-nums text-muted">{formatINR(hero.price)}</p>
                </div>
                <ArrowRightIcon size={18} className="shrink-0 text-primary" />
              </div>
            </Link>
          ) : null}
        </div>
      </section>

      {/* -------------------------------------------------------- PROMISES */}
      <section aria-label="Delivery and payment" className="border-y border-line">
        <ul className="mx-auto grid max-w-7xl grid-cols-2 gap-px bg-line lg:grid-cols-4">
          {PROMISES.map((p) => (
            <li key={p.title} className="bg-cream px-4 py-6 sm:px-6">
              <p className="font-medium">{p.title}</p>
              <p className="mt-1 text-sm text-muted">{p.body}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* ------------------------------------------------------- THE RANGE */}
      {featured.length ? (
        <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-28">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-section max-w-[16ch]">Start with these</h2>
            <Link
              to="/shop"
              viewTransition
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-ink transition-colors hover:text-primary"
            >
              Shop all {total} <ArrowRightIcon size={16} />
            </Link>
          </div>
          <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-12 sm:gap-x-6 md:grid-cols-4">
            {featured.map((product) => (
              <div key={product.slug} className="reveal flex">
                <ProductCard product={product} />
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* ----------------------------------------------- INSIDE THE JAR */}
      {hero ? (
        <section className="relative overflow-hidden bg-primary text-cream">
          <div className="mx-auto grid max-w-7xl gap-12 px-4 py-20 sm:px-6 md:grid-cols-[0.9fr_1.1fr] md:gap-16 md:py-28">
            <div className="md:sticky md:top-32 md:self-start">
              <h2 className="text-section">What goes into the night cream</h2>
              <p className="mt-5 max-w-[42ch] leading-relaxed text-cream/85">
                Four ingredients do most of the work. The full list is printed on every pack and
                on the product page, in order of quantity.
              </p>
              <Link
                to={`/products/${hero.slug}`}
                viewTransition
                className="mt-8 inline-flex min-h-12 items-center gap-2 rounded-full bg-cream px-7 text-sm font-medium text-primary transition-transform duration-300 hover:scale-[1.02]"
              >
                Read the full ingredient list <ArrowRightIcon size={18} />
              </Link>
            </div>

            <dl className="divide-y divide-cream/20 border-y border-cream/20">
              {INGREDIENTS.map((ing) => (
                <div key={ing.name} className="reveal grid gap-2 py-7 sm:grid-cols-[1fr_1.3fr] sm:gap-8">
                  <dt>
                    <span className="block font-display text-3xl leading-tight">{ing.name}</span>
                    <span className="mt-1 block text-sm text-cream/70">{ing.inci}</span>
                  </dt>
                  <dd className="leading-relaxed text-cream/90 sm:pt-1.5">{ing.body}</dd>
                </div>
              ))}
              <p className="py-6 text-sm text-cream/80">
                New to retinol? Start with 3 nights a week, and wear sunscreen every morning.
              </p>
            </dl>
          </div>
        </section>
      ) : null}

      {/* ------------------------------------------------------ CATEGORIES */}
      {categories.length ? (
        <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-28">
          <h2 className="text-section">Shop by shelf</h2>
          <div className="mt-10 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
            {categories.map((c) => (
              <Link
                key={c.id}
                to={`/shop?category=${c.id}`}
                viewTransition
                className="reveal group block"
              >
                <div className="relative aspect-square overflow-hidden rounded-card bg-cream-dark">
                  {c.image ? (
                    <img
                      src={c.image}
                      {...responsive(c.image, "(min-width: 1024px) 22vw, 45vw")}
                      alt=""
                      width={600}
                      height={600}
                      loading="lazy"
                      decoding="async"
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-[var(--ease-out-quint)] group-hover:scale-[1.05]"
                    />
                  ) : null}
                </div>
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <h3 className="font-display text-xl sm:text-2xl">{CATEGORIES[c.id].name}</h3>
                  <span className="text-sm tabular-nums text-muted">{c.count}</span>
                </div>
                <p className="mt-1 text-sm text-muted">{CATEGORIES[c.id].blurb}</p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* -------------------------------------------- REVIEWS / NEW LABEL */}
      <section className="bg-cream-dark">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-28">
          {reviews.length ? (
            <>
              <h2 className="text-section">From people who've used it</h2>
              <ul className="mt-10 grid gap-x-10 gap-y-12 md:grid-cols-3">
                {reviews.map((r, i) => (
                  <li key={`${r.slug}-${r.author}-${i}`} className="reveal">
                    <Stars rating={r.rating} showNumber={false} size={15} />
                    <blockquote className="mt-4 font-display text-2xl leading-snug">
                      {r.body}
                    </blockquote>
                    <p className="mt-4 text-sm text-muted">
                      <span className="font-medium text-ink">{r.author}</span>
                      {r.city ? `, ${r.city}` : ""} · {reviewMonth(r.date)}
                      {r.productName ? (
                        <>
                          {" · "}
                          <Link to={`/products/${r.slug}`} className="underline underline-offset-2 hover:text-primary">
                            {r.productName}
                          </Link>
                        </>
                      ) : null}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="grid gap-10 md:grid-cols-[1.2fr_1fr] md:items-end">
              <div>
                <h2 className="text-section max-w-[18ch]">A new label, so no reviews yet.</h2>
                <p className="mt-5 max-w-[52ch] text-lg leading-relaxed text-muted">
                  We'd rather show you nothing than make something up. As customers send us
                  their reviews, they'll appear here and on each product, in their own words.
                </p>
              </div>
              {whatsappConfigured ? (
                <div className="md:justify-self-end">
                  <p className="text-muted">Questions before you order?</p>
                  <a
                    href={`https://wa.me/${SITE.whatsapp}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex min-h-12 items-center gap-2.5 rounded-full bg-ink px-6 text-sm font-medium text-cream transition-colors hover:bg-primary"
                  >
                    <WhatsAppIcon size={18} /> WhatsApp {whatsappDisplay}
                  </a>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </section>

      {/* ---------------------------------------------------------- ORDER */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-28">
        <h2 className="text-section">How your order reaches you</h2>
        <ol className="mt-10 grid gap-10 md:grid-cols-3 md:gap-12">
          {[
            ["Order here", "Pay online, or choose Cash on Delivery and pay at your door."],
            ["We pack and ship", "Sealed packs, sent from Bhavnagar. Delivery takes 3–7 business days."],
            ["Track it", "With your order number on Track an order, or ask us on WhatsApp."],
          ].map(([title, body], i) => (
            <li key={title} className="reveal border-t border-ink pt-5">
              <span className="font-display text-5xl tabular-nums text-primary">{i + 1}</span>
              <h3 className="mt-3 font-display text-2xl">{title}</h3>
              <p className="mt-2 max-w-[36ch] text-muted">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ------------------------------------------------------------ FAQ */}
      <section className="mx-auto max-w-3xl px-4 pb-8 sm:px-6">
        <h2 className="text-section text-center">Questions, answered</h2>
        <FaqList items={GENERAL_FAQS} className="mt-10" />
        <p className="mt-6 text-center text-muted">
          Something else?{" "}
          <Link to="/contact" className="font-medium text-primary underline-offset-4 hover:underline">
            Ask us directly
          </Link>
          .
        </p>
      </section>
    </>
  );
}
