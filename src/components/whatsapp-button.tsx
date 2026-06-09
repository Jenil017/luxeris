"use client";

import { usePathname } from "next/navigation";
import { SITE, whatsappConfigured } from "@/lib/site";
import { WhatsAppIcon } from "./icons";

// Hidden inside the checkout funnel so the floating button never covers the
// order total / primary CTA, and to keep the path to purchase distraction-free.
const HIDE_ON = ["/cart", "/checkout"];

export default function WhatsAppButton() {
  const pathname = usePathname();
  // Never render a button that points at an unconfigured / placeholder number.
  if (!whatsappConfigured) return null;
  if (HIDE_ON.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return null;
  }

  const message = encodeURIComponent(
    "Hi Luxeris! I have a question about your products.",
  );
  return (
    <a
      href={`https://wa.me/${SITE.whatsapp}?text=${message}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with us on WhatsApp"
      className="fixed bottom-5 right-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lift transition-transform hover:scale-105 active:scale-95"
      style={{ bottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
    >
      <WhatsAppIcon size={30} />
    </a>
  );
}
