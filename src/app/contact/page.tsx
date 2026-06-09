import type { Metadata } from "next";
import ContactForm from "@/components/contact-form";
import { SITE, whatsappConfigured, whatsappDisplay } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: "Get in touch with the Luxeris team.",
};

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
      <p className="eyebrow text-primary">Contact</p>
      <h1 className="mt-3 font-display text-4xl sm:text-5xl">Get in touch</h1>
      <p className="mt-3 max-w-xl text-muted">
        Questions about a product, an order, or a partnership? We&apos;d love to
        hear from you.
      </p>

      <div className="mt-12 grid gap-12 md:grid-cols-[1fr_320px]">
        <ContactForm />

        <aside className="space-y-6">
          <div>
            <h2 className="eyebrow text-muted">Email</h2>
            <a
              href="mailto:hello@luxeris.in"
              className="mt-1.5 block text-ink transition-colors hover:text-primary"
            >
              hello@luxeris.in
            </a>
          </div>
          {whatsappConfigured ? (
            <div>
              <h2 className="eyebrow text-muted">WhatsApp</h2>
              <a
                href={`https://wa.me/${SITE.whatsapp}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1.5 block text-ink transition-colors hover:text-primary"
              >
                {whatsappDisplay}
              </a>
            </div>
          ) : null}
          <div>
            <h2 className="eyebrow text-muted">Support hours</h2>
            <p className="mt-1.5 text-ink">Mon–Sat · 10am – 6pm IST</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
