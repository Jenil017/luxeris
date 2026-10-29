import { useEffect } from "react";

// Registers the service worker once, app-wide. This is registration logic only
// (renders nothing) — the only user-facing install affordance lives on /login.
//
// Registered in production only: a service worker that caches /assets/ in
// development fights Vite HMR. To test the install flow locally, run a prod
// build (`pnpm build && wrangler dev`).
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    if (!("serviceWorker" in navigator)) return;

    const register = () => {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => {
          /* registration is best-effort; the site works without it */
        });
    };

    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);

  return null;
}
