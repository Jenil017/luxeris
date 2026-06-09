import type { Metadata, Viewport } from "next";
import { Fraunces, Hanken_Grotesk } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { CartProvider } from "@/components/cart-context";
import Header from "@/components/header";
import Footer from "@/components/footer";
import CartDrawer from "@/components/cart-drawer";
import WhatsAppButton from "@/components/whatsapp-button";
import ServiceWorkerRegister from "@/components/service-worker-register";
import JsonLd from "@/components/json-ld";
import { SITE } from "@/lib/site";
import { organizationLd, websiteLd } from "@/lib/seo";

// Distinctive, characterful pairing (avoids generic Inter/Arial):
// Fraunces — a soft, high-contrast "old-style" serif for display.
// Hanken Grotesk — a warm, highly legible grotesque for body copy.
const hanken = Hanken_Grotesk({
  variable: "--font-hanken",
  subsets: ["latin"],
  display: "swap",
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  axes: ["opsz", "SOFT"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: "Luxeris — Skincare, Haircare & Home Care",
    template: "%s · Luxeris",
  },
  description:
    "Clean, effective skincare, haircare & home care. Pomegranate night creams, rosemary hair growth shampoo and more — shipped across India.",
  keywords: [
    "pomegranate night cream",
    "retinol bakuchiol",
    "rosemary hair growth shampoo",
    "toilet cleaner tablets",
    "skincare India",
    "home care",
  ],
  openGraph: {
    title: "Luxeris — Skincare, Haircare & Home Care",
    description:
      "Clean, effective skincare, haircare & home care, shipped across India.",
    type: "website",
    siteName: "Luxeris",
    url: SITE.url,
    locale: "en_IN",
  },
  twitter: {
    card: "summary_large_image",
    title: "Luxeris — Skincare, Haircare & Home Care",
    description:
      "Clean, effective skincare, haircare & home care, shipped across India.",
  },
  applicationName: "Luxeris",
  appleWebApp: {
    capable: true,
    title: "Luxeris",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#3b6b47",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${hanken.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-cream text-ink">
        <JsonLd data={organizationLd()} />
        <JsonLd data={websiteLd()} />
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <CartProvider>
          <Header />
          <main id="main" className="flex-1">
            {children}
          </main>
          <Footer />
          <CartDrawer />
          <WhatsAppButton />
          <ServiceWorkerRegister />
          <Analytics />
        </CartProvider>
      </body>
    </html>
  );
}
