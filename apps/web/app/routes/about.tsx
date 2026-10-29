import { Link } from "react-router";
import type { Route } from "./+types/about";
import { pageMeta } from "~/lib/meta";
import { ArrowRightIcon } from "~/components/icons";

export const meta: Route.MetaFunction = () =>
  pageMeta({
    title: "Our Story",
    description:
      "Why Luxeris exists — a small, honest edit of skincare, haircare and home care, tried and trusted before it earns a place in the store.",
    path: "/about",
  });

export default function AboutPage() {
  return (
    <div>
      {/* Hero */}
      <section className="grain relative overflow-hidden bg-cream-dark">
        <div className="mx-auto max-w-3xl px-4 py-20 text-center sm:px-6">
          <p className="eyebrow text-primary">Our Story</p>
          <h1 className="mt-4 font-display text-4xl leading-tight sm:text-6xl">
            The good stuff, gathered in one place.
          </h1>
          <p className="mt-6 text-lg text-muted">
            Luxeris isn&apos;t built on hype. It&apos;s a small, honest edit of
            skincare, haircare and home care — products we&apos;ve actually used
            and would happily recommend to the people we care about.
          </p>
        </div>
      </section>

      {/* Intro */}
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <div className="space-y-5 text-lg leading-relaxed text-muted">
          <p>
            It started with a handful of products that genuinely worked. Using
            them day after day, we kept coming back to the same question: why is
            it so hard to find things that actually do what they promise —
            without the inflated prices or the endless marketing noise?
          </p>
          <p>
            So we went looking. We dug through the market, compared the options,
            tried what looked promising, and quietly set aside anything that
            didn&apos;t hold up. What made it through that process is what you
            find here — nothing padded out just to fill a catalogue.
          </p>
          <p>
            We don&apos;t manufacture these products, and we won&apos;t pretend
            otherwise. What we do is choose carefully, price them fairly, pack
            them properly, and stand behind every order. If something
            isn&apos;t right, you&apos;ll always reach a real person.
          </p>
        </div>
      </section>

      {/* Values */}
      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        <div className="grid gap-10 border-t border-line pt-16 sm:grid-cols-3">
          {[
            {
              title: "Tried, not guessed",
              body: "Every product earns its spot. If we wouldn't use it ourselves, it doesn't make the shelf.",
            },
            {
              title: "Fair pricing",
              body: "Quality you can feel, priced for everyday use — without the inflated markups.",
            },
            {
              title: "Made for India",
              body: "Nationwide shipping, Cash on Delivery, and support that actually replies — any day, any time.",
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
          <h2 className="font-display text-3xl sm:text-4xl">Have a look around.</h2>
          <Link
            to="/shop"
            className="mt-8 inline-flex items-center gap-2 rounded-full bg-cream px-7 py-3.5 text-sm font-medium text-primary transition-transform hover:scale-[1.02] active:scale-95"
          >
            Shop the edit <ArrowRightIcon size={18} />
          </Link>
        </div>
      </section>
    </div>
  );
}
