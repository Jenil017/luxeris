import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon } from "@/components/icons";

export const metadata: Metadata = {
  title: "Our Story",
  description:
    "Luxeris — clean, effective skincare, haircare and home care made for everyday rituals.",
};

export default function AboutPage() {
  return (
    <div>
      {/* Hero */}
      <section className="grain relative overflow-hidden bg-cream-dark">
        <div className="mx-auto max-w-3xl px-4 py-20 text-center sm:px-6">
          <p className="eyebrow text-primary">Our Story</p>
          <h1 className="mt-4 font-display text-4xl leading-tight sm:text-6xl">
            Small rituals, made beautifully.
          </h1>
          <p className="mt-6 text-lg text-muted">
            Luxeris is built on a simple belief: effective formulas
            don&apos;t need to be complicated, and good things shouldn&apos;t be
            out of reach.
          </p>
        </div>
      </section>

      {/* Intro */}
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <div className="space-y-5 text-lg leading-relaxed text-muted">
          <p>
            We started Luxeris to bring considered, results-led products to
            everyday Indian homes — without the markups, the jargon, or the
            overwhelm. Every formula earns its place: proven actives at
            meaningful levels, plant-forward ingredients, and finishes that feel
            as good as they work.
          </p>
          <p>
            From a pomegranate night cream that renews while you sleep, to a
            rosemary shampoo that supports thicker, stronger hair, to home
            essentials that make the everyday effortless — we make things we
            actually want to use ourselves.
          </p>
        </div>
      </section>

      {/* Values */}
      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        <div className="grid gap-10 border-t border-line pt-16 sm:grid-cols-3">
          {[
            {
              title: "Honest formulas",
              body: "No filler claims. Active ingredients you can read, understand and trust.",
            },
            {
              title: "Fair pricing",
              body: "Premium quality without the premium markup — priced for everyday use.",
            },
            {
              title: "Made for India",
              body: "Nationwide shipping, Cash on Delivery, and support that actually responds.",
            },
          ].map((v) => (
            <div key={v.title}>
              <h3 className="font-display text-2xl">{v.title}</h3>
              <p className="mt-3 text-muted">{v.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="grain relative overflow-hidden bg-primary text-cream">
        <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
          <h2 className="font-display text-3xl sm:text-4xl">
            Find your everyday ritual.
          </h2>
          <Link
            href="/shop"
            className="mt-8 inline-flex items-center gap-2 rounded-full bg-cream px-7 py-3.5 text-sm font-medium text-primary transition-transform hover:scale-[1.02] active:scale-95"
          >
            Shop the collection <ArrowRightIcon size={18} />
          </Link>
        </div>
      </section>
    </div>
  );
}
