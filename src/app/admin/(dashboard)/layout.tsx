import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { logout } from "@/lib/actions/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin", robots: { index: false } };

const NAV = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/customers", label: "Customers" },
];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session || session.role !== "admin") redirect("/admin/login");

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <div className="flex items-center gap-6">
          <span className="font-display text-xl">Luxeris Admin</span>
          <nav className="flex flex-wrap gap-5 text-sm">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className="text-ink transition-colors hover:text-primary"
              >
                {n.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <Link href="/" className="text-muted hover:text-primary">
            View store ↗
          </Link>
          <form action={logout}>
            <button
              type="submit"
              className="rounded-full border border-line px-4 py-1.5 transition-colors hover:border-primary hover:text-primary"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
      <div className="py-8">{children}</div>
    </div>
  );
}
