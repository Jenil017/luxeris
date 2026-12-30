import { useEffect, useState, type ComponentType } from "react";
import { Link, Outlet, ScrollRestoration, useLocation, useMatches, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { signOut } from "@lux/ui/api";
import { useSession } from "@lux/ui/session";
import { MenuIcon, XIcon } from "@lux/ui/icons";
import { BoxIcon, ExternalIcon, GridIcon, ListIcon, LogOutIcon, ReceiptIcon, SettingsIcon, UsersIcon } from "../components/ui/icons";
import { useModal } from "../components/ui/confirm-dialog";
import { Spinner } from "../components/ui/button";
import { cx, storeUrl } from "../lib";
import { NotificationBell } from "../components/admin/notification-bell";

export interface RouteHandle {
  title: string;
}

// Declared once; the same predicate drives the active style and aria-current.
const NAV: { to: string; label: string; icon: ComponentType<{ size?: number }>; exact?: boolean }[] = [
  { to: "/", label: "Dashboard", icon: GridIcon, exact: true },
  { to: "/orders", label: "Orders", icon: ReceiptIcon },
  { to: "/products", label: "Products", icon: BoxIcon },
  { to: "/customers", label: "Customers", icon: UsersIcon },
  { to: "/master-config", label: "Master config", icon: ListIcon },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
];

const isActive = (pathname: string, item: (typeof NAV)[number]) =>
  pathname === item.to || (!item.exact && pathname.startsWith(`${item.to}/`));

function Wordmark({ onClick }: { onClick?: () => void }) {
  return (
    <Link to="/" onClick={onClick} aria-label="Luxeris Admin home" className="flex items-center gap-2 rounded-md px-1">
      <img src="/logo.svg" alt="" width={96} height={22} className="h-[22px] w-auto" />
      <span className="text-xs font-medium text-muted">Admin</span>
    </Link>
  );
}

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const session = useSession();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    await signOut();
    queryClient.clear();
    navigate("/login", { replace: true });
  }

  const name = session?.name ?? "Admin";
  return (
    <div className="flex h-full flex-col">
      <nav aria-label="Main" className="flex-1 space-y-0.5 px-3 py-4">
        {NAV.map((item) => {
          const active = isActive(pathname, item);
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cx(
                "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors lg:min-h-10",
                active ? "bg-primary/10 text-primary-dark" : "text-ink/80 hover:bg-cream-dark hover:text-ink",
              )}
            >
              <span className={active ? "text-primary" : "text-muted"}>
                <Icon size={18} />
              </span>
              {item.label}
            </Link>
          );
        })}
        <a
          href={storeUrl()}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm text-muted transition-colors hover:bg-cream-dark hover:text-ink lg:min-h-10"
        >
          <ExternalIcon size={18} />
          View store
        </a>
      </nav>
      <div className="flex items-center gap-3 border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-cream" aria-hidden="true">
          {name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{name}</p>
          <p className="truncate text-xs text-muted">Store admin</p>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          aria-label="Sign out"
          title="Sign out"
          className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-cream-dark hover:text-berry lg:size-10"
        >
          {signingOut ? <Spinner /> : <LogOutIcon />}
        </button>
      </div>
    </div>
  );
}

function useDocumentTitle() {
  const matches = useMatches();
  const title = [...matches].reverse().find((m) => (m.handle as RouteHandle | undefined)?.title)?.handle as RouteHandle | undefined;
  useEffect(() => {
    document.title = title ? `${title.title} · Luxeris Admin` : "Luxeris Admin";
  }, [title]);
}

export default function Shell() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawer = useModal(drawerOpen);
  useDocumentTitle();

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)] print:block">
      <a href="#main" className="skip-link">
        Skip to content
      </a>

      <aside className="sticky top-0 hidden h-dvh print:hidden! flex-col border-r border-line bg-white lg:flex">
        <div className="flex h-16 items-center justify-between pr-3 pl-5">
          <Wordmark />
          <NotificationBell />
        </div>
        <SidebarBody />
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-1100 flex h-14 items-center gap-1 border-b border-line bg-cream/95 px-2 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden print:hidden">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu"
            aria-expanded={drawerOpen}
            className="flex size-11 items-center justify-center rounded-lg text-ink hover:bg-cream-dark"
          >
            <MenuIcon size={22} />
          </button>
          <Wordmark />
          <div className="ml-auto">
            <NotificationBell />
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-[1600px] px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8 print:max-w-none print:p-0">
          <Outlet />
        </main>
      </div>

      <dialog
        ref={drawer}
        aria-label="Menu"
        onCancel={(e) => {
          e.preventDefault();
          setDrawerOpen(false);
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) setDrawerOpen(false);
        }}
        className="drawer m-0 h-dvh max-h-none w-72 max-w-[85vw] border-0 border-r border-line bg-white p-0 backdrop:bg-ink/40 lg:hidden"
      >
        <div className="flex h-full flex-col">
          <div className="flex h-14 items-center justify-between pr-2 pl-4">
            <Wordmark onClick={() => setDrawerOpen(false)} />
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close menu"
              className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-cream-dark"
            >
              <XIcon size={20} />
            </button>
          </div>
          <SidebarBody onNavigate={() => setDrawerOpen(false)} />
        </div>
      </dialog>
      <ScrollRestoration />
    </div>
  );
}
