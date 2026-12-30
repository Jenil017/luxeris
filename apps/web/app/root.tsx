import { isRouteErrorResponse, Link, Links, Meta, Outlet, Scripts, ScrollRestoration } from "react-router";
import type { Route } from "./+types/root";
import "./app.css";
import { CartProvider } from "~/components/cart-context";
import Header from "~/components/header";
import Footer from "~/components/footer";
import CartDrawer from "~/components/cart-drawer";
import ServiceWorkerRegister from "~/components/service-worker-register";
import JsonLd from "~/components/json-ld";
import { organizationLd, websiteLd } from "~/lib/seo";
import { pageMeta } from "~/lib/meta";
import { useStore } from "~/lib/store";
import { getCategories, getStore } from "@lux/core/settings";
import { ErrorDialog } from "@lux/ui/error-dialog";

const BEACON_TOKEN = import.meta.env.VITE_CF_BEACON_TOKEN;

export const links: Route.LinksFunction = () => [
  { rel: "icon", href: "/icon.svg", type: "image/svg+xml" },
  { rel: "apple-touch-icon", href: "/apple-icon.png" },
  { rel: "manifest", href: "/manifest.webmanifest" },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#b7162d" />
        <meta name="application-name" content="Luxeris" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Luxeris" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="format-detection" content="telephone=no" />
        <Meta />
        <Links />
      </head>
      <body className="min-h-full flex flex-col bg-cream text-ink">
        {children}
        <ScrollRestoration />
        <Scripts />
        {BEACON_TOKEN && (
          <script
            defer
            src="https://static.cloudflareinsights.com/beacon.min.js"
            data-cf-beacon={JSON.stringify({ token: BEACON_TOKEN })}
          />
        )}
      </body>
    </html>
  );
}

export async function loader() {
  const [store, categories] = await Promise.all([getStore(), getCategories()]);
  return { store, categories };
}

export const meta: Route.MetaFunction = () => pageMeta();

export default function App() {
  const store = useStore();
  return (
    <>
      <JsonLd data={organizationLd(store)} />
      <JsonLd data={websiteLd()} />
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <CartProvider>
        <Header />
        <main id="main" className="flex-1">
          <Outlet />
        </main>
        <Footer />
        <CartDrawer />
        <ServiceWorkerRegister />
      </CartProvider>
      <ErrorDialog />
    </>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main id="main" className="mx-auto flex max-w-xl flex-1 flex-col items-center px-4 py-28 text-center sm:px-6">
      <title>{notFound ? "Page not found · Luxeris" : "Something went wrong · Luxeris"}</title>
      <h1 className="text-section">{notFound ? "This page doesn't exist" : "Something went wrong"}</h1>
      <p className="mt-4 text-muted">
        {notFound
          ? "The page you're looking for doesn't exist or has moved."
          : "Please refresh the page or try again in a moment."}
      </p>
      <Link
        to="/"
        className="mt-8 rounded-full bg-primary px-7 py-3.5 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
      >
        Back to home
      </Link>
    </main>
  );
}
