import { Link } from "react-router";
import type { Route } from "./+types/home";
import { getFeatured } from "@lux/core/catalog";
import { CATEGORIES } from "@lux/core/products";
import { formatINR } from "@lux/core/format";
import { FEATURED_TESTIMONIALS } from "@lux/core/reviews";
import { GENERAL_FAQS } from "@lux/core/faqs";
import { faqLd } from "~/lib/seo";
import { pageMeta } from "~/lib/meta";
import ProductCard from "~/components/product-card";
import Stars from "~/components/stars";
import FaqList from "~/components/faq";
import JsonLd from "~/components/json-ld";
import { ArrowRightIcon, LeafIcon, SparkleIcon, ShieldIcon } from "~/components/icons";

export async function loader() {
  return { featured: await getFeatured() };
}

export const meta: Route.MetaFunction = () => pageMeta({ path: "/" });

const CATEGORY_ORDER = ["skincare", "haircare", "homecare"] as const;

export default function HomePage({ loaderData }: Route.ComponentProps) {
  const { featured } = loaderData;

  return (
    <>
      <JsonLd data={faqLd(GENERAL_FAQS)} />
      {/* ---------------------------------------------------------- HERO */}
      <section className="relative overflow-hidden bg-cream">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 md:grid-cols-2 md:py-24">
          <div className="relative z-10">
            <p className="eyebrow animate-fade-up text-primary">
              Skin · Hair · Home
            </p>
            <h1
              className="animate-fade-up mt-4 text-balance font-display text-5xl leading-[1.02] text-ink sm:text-6xl lg:text-7xl"
              style={{ animationDelay: "0.05s" }}
            >
              Quiet luxury for
              <span className="block italic text-primary">skin, hair & home.</span>
            </h1>
            <p
              className="animate-fade-up mt-6 max-w-md text-lg text-muted"
              style={{ animationDelay: "0.12s" }}
            >
              A handpicked edit of skincare, haircare and home care —
              pomegranate night creams, rosemary hair-growth shampoo and
              effortless home essentials. Tried, trusted, shipped across India.
            </p>
            <div
              className="animate-fade-up mt-9 flex flex-wrap items-center gap-4"
              style={{ animationDelay: "0.2s" }}
            >
              <Link
                to="/shop"
                className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-medium text-cream shadow-soft transition-all duration-200 hover:bg-primary-dark active:scale-95"
              >
                Shop the collection <ArrowRightIcon size={18} />
              </Link>
              <Link
                to="/shop?category=skincare"
                className="inline-flex items-center gap-2 rounded-full border border-ink/15 px-7 py-3.5 text-sm font-medium text-ink transition-colors hover:border-primary hover:text-primary"
              >
                Explore skincare
              </Link>
            </div>
          </div>

          {/* hero product */}
          <div
            className="animate-fade-up relative mx-auto w-full max-w-md"
            style={{ animationDelay: "0.15s" }}
          >
            <div className="absolute inset-6 -rotate-3 rounded-[2rem] border border-gold/40" aria-hidden />
            <div className="relative aspect-square overflow-hidden rounded-[2rem] bg-cream-dark shadow-lift">
              {/* Above-the-fold hero / LCP — no lazy loading */}
              <img
                src="/products/pomegranate-night-cream-retinol-bakuchiol/1.jpg"
                alt="Pomegranate Youth Renewal Night Cream"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover"
              />
            </div>
            <div className="absolute -bottom-5 left-6 rounded-2xl bg-cream px-5 py-3 shadow-lift">
              <p className="text-xs text-muted">Bestseller</p>
              <p className="font-display text-lg leading-tight">Night Cream</p>
              <p className="text-sm font-semibold text-primary">{formatINR(699)}</p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------- FEATURED */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="eyebrow text-muted">Loved by you</p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl">Bestsellers</h2>
          </div>
          <Link
            to="/shop"
            className="hidden items-center gap-1.5 text-sm text-ink transition-colors hover:text-primary sm:inline-flex"
          >
            View all <ArrowRightIcon size={16} />
          </Link>
        </div>

        <div className="mt-10 grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4">
          {featured.map((product) => (
            <ProductCard key={product.slug} product={product} />
          ))}
        </div>
      </section>

      {/* ----------------------------------------------------- CATEGORIES */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="text-center">
          <p className="eyebrow text-muted">Shop by need</p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl">Categories</h2>
        </div>
        <div className="mt-10 grid gap-6 sm:grid-cols-3">
          {CATEGORY_ORDER.map((id) => {
            const cat = CATEGORIES[id];
            return (
              <Link
                key={id}
                to={`/shop?category=${id}`}
                className="group rounded-card border border-line bg-cream p-8 transition-all duration-300 hover:-translate-y-1 hover:shadow-soft"
              >
                <h3 className="font-display text-2xl text-ink">{cat.name}</h3>
                <p className="mt-2 text-sm text-muted">{cat.blurb}</p>
                <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
                  Shop now{" "}
                  <ArrowRightIcon
                    size={16}
                    className="transition-transform group-hover:translate-x-1"
                  />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* ------------------------------------------------- BEFORE / AFTER */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="grid items-center gap-10 md:grid-cols-2">
          <div>
            <p className="eyebrow text-muted">Real results</p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl">
              See the difference
            </h2>
            <p className="mt-4 max-w-md text-muted">
              Skincare and haircare reward consistency. Used regularly over 6–8
              weeks, these are the kinds of products people stick with — and
              that&apos;s the difference good ingredients make.
            </p>
            <Link
              to="/shop"
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-medium text-cream transition-colors hover:bg-primary-dark active:scale-95"
            >
              Start your ritual <ArrowRightIcon size={18} />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "Before", src: "/before.png" },
              { label: "After", src: "/after.png" },
            ].map(({ label, src }) => (
              <figure
                key={label}
                className="relative aspect-[5/4] overflow-hidden rounded-card border border-line bg-cream-dark"
              >
                <img
                  src={src}
                  alt={`${label} — skincare and haircare results come with consistent use`}
                  loading="lazy"
                  decoding="async"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------- TESTIMONIALS */}
      <section className="bg-cream-dark">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="text-center">
            <p className="eyebrow text-muted">What customers say</p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl">
              Loved across India
            </h2>
          </div>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {FEATURED_TESTIMONIALS.map((t) => (
              <figure
                key={t.author}
                className="rounded-card border border-line bg-cream p-6 shadow-soft"
              >
                <Stars rating={t.rating} showNumber={false} size={15} />
                <blockquote className="mt-3 font-display text-lg leading-snug">
                  "{t.title}"
                </blockquote>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  {t.body}
                </p>
                <figcaption className="mt-4 text-sm">
                  <span className="font-medium">{t.author}</span>
                  <span className="text-muted"> · {t.product}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------- THE EDIT */}
      <section className="grain relative overflow-hidden bg-primary text-cream">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="max-w-2xl">
            <p className="eyebrow text-gold-light">Why Luxeris</p>
            <h2 className="mt-3 font-display text-3xl sm:text-4xl">
              Chosen with care, recommended honestly.
            </h2>
          </div>
          <div className="mt-12 grid gap-10 sm:grid-cols-3">
            {[
              {
                icon: SparkleIcon,
                title: "Proven actives",
                body: "We look for products built on proven actives — retinol, bakuchiol, niacinamide — not empty claims.",
              },
              {
                icon: LeafIcon,
                title: "Plant-forward",
                body: "Pomegranate and rosemary botanicals, front and centre.",
              },
              {
                icon: ShieldIcon,
                title: "Made for India",
                body: "Fairly priced, COD available, and shipped to your door nationwide.",
              },
            ].map(({ icon: Icon, title, body }) => (
              <div key={title}>
                <Icon size={28} className="text-gold-light" />
                <h3 className="mt-4 font-display text-xl">{title}</h3>
                <p className="mt-2 text-sm text-cream/80">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ FAQ */}
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <div className="text-center">
          <p className="eyebrow text-muted">Good to know</p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl">
            Frequently asked
          </h2>
        </div>
        <FaqList items={GENERAL_FAQS} className="mt-8" />
        <p className="mt-6 text-center text-sm text-muted">
          Still have a question?{" "}
          <Link to="/contact" className="text-primary hover:underline">
            Get in touch
          </Link>
          .
        </p>
      </section>
    </>
  );
}
