import { Link } from "react-router";
import type { Route } from "./+types/contact";
import { phoneDisplay, storeLocation, whatsappLink } from "@lux/core/store";
import { useStore } from "~/lib/store";
import { pageMeta } from "~/lib/meta";
import { WhatsAppIcon } from "@lux/ui/icons";

export const meta: Route.MetaFunction = () =>
  pageMeta({
    title: "Contact",
    description:
      "Reach the Luxeris team in Bhavnagar on WhatsApp. Questions about a product or an order are answered by a person.",
    path: "/contact",
  });

export default function ContactPage() {
  const store = useStore();
  return (
    <div className="mx-auto max-w-2xl px-4 pb-8 pt-10 sm:px-6 sm:pt-16">
      <h1 className="text-section">Talk to us</h1>
      <p className="mt-4 max-w-[52ch] text-lg leading-relaxed text-muted">
        A question about a product, an order or a return? WhatsApp is the quickest way to
        reach us, and a person from our team replies.
      </p>

      <a
        href={whatsappLink(store.whatsapp, "Hi Luxeris! I have a question.")}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-8 inline-flex min-h-12 items-center gap-3 rounded-full bg-ink px-7 text-sm font-medium text-cream transition-colors hover:bg-primary"
      >
        <WhatsAppIcon size={22} />
        WhatsApp {phoneDisplay(store.whatsapp)}
      </a>

      <dl className="mt-12 grid gap-8 border-t border-line pt-10 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-muted">Based in</dt>
          <dd className="mt-1 text-lg">{storeLocation(store)}, India</dd>
        </div>
        {store.email ? (
          <div>
            <dt className="text-sm text-muted">Email</dt>
            <dd className="mt-1 text-lg">
              <a href={`mailto:${store.email}`} className="hover:text-primary">
                {store.email}
              </a>
            </dd>
          </div>
        ) : null}
        <div className="sm:col-span-2">
          <dt className="text-sm text-muted">Seller</dt>
          <dd className="mt-1 leading-relaxed">
            {store.legalName}
            {store.address ? <>, {store.address}</> : null}, {storeLocation(store)}
            {store.pincode ? ` ${store.pincode}` : ""}
            {store.gstin ? <span className="block text-sm text-muted">GSTIN {store.gstin}</span> : null}
          </dd>
        </div>
        {store.grievanceName ? (
          <div className="sm:col-span-2">
            <dt className="text-sm text-muted">Grievance officer</dt>
            <dd className="mt-1 leading-relaxed">
              {store.grievanceName}
              {store.grievanceEmail ? (
                <>
                  {" · "}
                  <a href={`mailto:${store.grievanceEmail}`} className="hover:text-primary">
                    {store.grievanceEmail}
                  </a>
                </>
              ) : null}
              {store.grievancePhone ? ` · ${store.grievancePhone}` : ""}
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
