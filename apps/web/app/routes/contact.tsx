import { Link } from "react-router";
import type { Route } from "./+types/contact";
import { SITE, whatsappDisplay } from "@lux/core/site";
import { pageMeta } from "~/lib/meta";
import { WhatsAppIcon } from "@lux/ui/icons";

export const meta: Route.MetaFunction = () =>
  pageMeta({
    title: "Contact",
    description:
      "Reach the Luxeris team in Bhavnagar on WhatsApp. Questions about a product or an order are answered by a person.",
    path: "/contact",
  });

const waMessage = encodeURIComponent("Hi Luxeris! I have a question.");

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 pb-8 pt-10 sm:px-6 sm:pt-16">
      <h1 className="text-section">Talk to us</h1>
      <p className="mt-4 max-w-[52ch] text-lg leading-relaxed text-muted">
        A question about a product, an order or a return? WhatsApp is the quickest way to
        reach us, and a person from our team replies.
      </p>

      <a
        href={`https://wa.me/${SITE.whatsapp}?text=${waMessage}`}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-8 inline-flex min-h-12 items-center gap-3 rounded-full bg-ink px-7 text-sm font-medium text-cream transition-colors hover:bg-primary"
      >
        <WhatsAppIcon size={22} />
        WhatsApp {whatsappDisplay}
      </a>

      <dl className="mt-12 grid gap-8 border-t border-line pt-10 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-muted">Based in</dt>
          <dd className="mt-1 text-lg">{SITE.location}, India</dd>
        </div>
        {SITE.email ? (
          <div>
            <dt className="text-sm text-muted">Email</dt>
            <dd className="mt-1 text-lg">
              <a href={`mailto:${SITE.email}`} className="hover:text-primary">
                {SITE.email}
              </a>
            </dd>
          </div>
        ) : null}
      </dl>

      <p className="mt-10 text-sm text-muted">
        Already ordered?{" "}
        <Link to="/track-order" className="font-medium text-primary underline-offset-4 hover:underline">
          Track your order
        </Link>{" "}
        with your order number and email.
      </p>
    </div>
  );
}
