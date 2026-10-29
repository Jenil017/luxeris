import { Link } from "react-router";
import type { Route } from "./+types/contact";
import { SITE } from "@lux/core/site";
import { pageMeta } from "~/lib/meta";
import { WhatsAppIcon } from "~/components/icons";

export const meta: Route.MetaFunction = () =>
  pageMeta({
    title: "Contact",
    description:
      "Reach the Luxeris team on WhatsApp — we're around any time and usually reply within a few hours.",
    path: "/contact",
  });

const waMessage = encodeURIComponent("Hi Luxeris! I have a question.");

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <p className="eyebrow text-primary">Contact</p>
      <h1 className="mt-3 font-display text-4xl sm:text-5xl">Get in touch</h1>
      <p className="mt-3 text-muted">
        Questions about a product or an order? The quickest way to reach us is
        on WhatsApp — message us any time and we&apos;ll get back to you within a
        few hours.
      </p>

      <a
        href={`https://wa.me/${SITE.whatsapp}?text=${waMessage}`}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-8 inline-flex items-center gap-3 rounded-full bg-[#25D366] px-7 py-3.5 text-sm font-medium text-white shadow-soft transition-transform hover:scale-[1.02] active:scale-95"
      >
        <WhatsAppIcon size={22} />
        Chat with us on WhatsApp
      </a>

      <div className="mt-12 grid gap-8 border-t border-line pt-10 sm:grid-cols-2">
        <div>
          <h2 className="eyebrow text-muted">Support hours</h2>
          <p className="mt-1.5 text-ink">Every day, around the clock</p>
          <p className="text-sm text-muted">
            Most messages answered within a few hours.
          </p>
        </div>
        <div>
          <h2 className="eyebrow text-muted">Where we are</h2>
          <p className="mt-1.5 text-ink">{SITE.location}, India</p>
        </div>
      </div>

      <p className="mt-10 text-sm text-muted">
        Already placed an order? You can check its status any time from your{" "}
        <Link to="/account" className="text-primary hover:underline">
          account
        </Link>
        .
      </p>
    </div>
  );
}
