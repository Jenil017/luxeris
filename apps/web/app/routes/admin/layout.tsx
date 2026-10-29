import { useState } from "react";
import { Link, Outlet, useNavigate, useLocation } from "react-router";
import RequireRole from "~/components/require-role";
import { api } from "~/lib/api";
import { clearToken } from "~/lib/session";

const NAV = [
  { to: "/admin", label: "Dashboard" },
  { to: "/admin/products", label: "Products" },
  { to: "/admin/orders", label: "Orders" },
  { to: "/admin/customers", label: "Customers" },
];

function AdminNav() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut(e: React.FormEvent) {
    e.preventDefault();
    setSigningOut(true);
    try {
      await api("/auth/logout", { method: "POST" });
    } finally {
      clearToken();
      navigate("/admin/login", { replace: true });
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <div className="flex items-center gap-6">
          <span className="font-display text-xl">Luxeris Admin</span>
          <nav className="flex flex-wrap gap-5 text-sm">
            {NAV.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                className={`transition-colors hover:text-primary ${
                  (n.to === "/admin" ? pathname === "/admin" : pathname.startsWith(n.to))
                    ? "font-medium text-primary"
                    : "text-ink"
                }`}
              >
                {n.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <Link to="/" className="text-muted hover:text-primary">
            View store ↗
          </Link>
          <form onSubmit={handleSignOut}>
            <button
              type="submit"
              disabled={signingOut}
              className="rounded-full border border-line px-4 py-1.5 transition-colors hover:border-primary hover:text-primary disabled:opacity-60"
            >
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </form>
        </div>
      </div>
      <div className="py-8">
        <Outlet />
      </div>
    </div>
  );
}

export default function AdminLayout() {
  return (
    <RequireRole role="admin">
      <AdminNav />
    </RequireRole>
  );
}
