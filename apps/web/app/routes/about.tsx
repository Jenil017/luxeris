import { Link } from "react-router";
import type { Route } from "./+types/about";
import { storeLocation } from "@lux/core/store";
import { useStore } from "~/lib/store";
import { pageMeta } from "~/lib/meta";
import { ArrowRightIcon } from "@lux/ui/icons";

export const meta: Route.MetaFunction = () =>
  pageMeta({
    title: "About us",
    description:
      "Luxeris is a skincare, haircare and home care label from Bhavnagar, Gujarat, sold directly to you across India.",
    path: "/about",
  });

// Facts only. Add the founders' own story here in their words when ready.
const PRACTICES = [
  {
    title: "Every ingredient, listed",
    body: "Each product page shows the full ingredient list, in the same order as the pack.",
  },
  {
    title: "Pay when it arrives",
    body: "Cash on Delivery anywhere we deliver, so you can hold the pack before you pay.",
  },
  {
    title: "Only real reviews",
    body: "We show reviews that customers send us, in their words. Until then, we show none.",
  },
  {
    title: "A person on the other end",
    body: "Questions and returns go to our team on WhatsApp, not a ticket queue.",
  },
];

export default function AboutPage() {
  const store = useStore();
  return (
    <div>
      <section className="mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 sm:pt-16 md:pb-24">
        <h1 className="text-hero max-w-[14ch]">
          Our own label, from <span className="text-primary">{store.city}.</span>
        </h1>
        <p className="mt-8 max-w-[56ch] text-lg leading-relaxed text-muted sm:text-xl">
          Luxeris makes pomegranate night creams with retinol and bakuchiol, a rosemary
          shampoo, and a few home care and wellness essentials. We sell them directly through
          this website and pack every order ourselves in {storeLocation(store)}.
        </p>
      </section>

      <section className="border-t border-line">
        <dl className="mx-auto grid max-w-7xl gap-px bg-line sm:grid-cols-2">
          {PRACTICES.map((p) => (
            <div key={p.title} className="reveal bg-cream px-4 py-10 sm:px-6 md:py-14">
              <dt className="text-2xl font-medium tracking-[-0.025em]">{p.title}</dt>
              <dd className="mt-3 max-w-[44ch] leading-relaxed text-muted">{p.body}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="bg-primary text-cream">
        <div className="mx-auto flex max-w-7xl flex-col items-start gap-6 px-4 py-16 sm:px-6 md:flex-row md:items-center md:justify-between md:py-20">
          <h2 className="text-section max-w-[18ch]">Start with the night cream.</h2>
          <Link
            to="/products/pomegranate-night-cream-retinol-bakuchiol"
            viewTransition
            className="inline-flex min-h-12 items-center gap-2 rounded-full bg-cream px-7 text-sm font-medium text-primary transition-transform duration-300 hover:scale-[1.02]"
          >
            See the product <ArrowRightIcon size={18} />
          </Link>
        </div>
      </section>
    </div>
  );
}
