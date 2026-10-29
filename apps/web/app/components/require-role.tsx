import { useEffect, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";
import { useSession, type Session } from "~/lib/session";

/**
 * Client-side gate for signed-in areas (tokens live in browser storage, so the
 * server can't see them during SSR). The API re-checks every request — this
 * only decides what to render and where to send signed-out visitors.
 */
export default function RequireRole({
  role,
  loginPath = role === "admin" ? "/admin/login" : "/login",
  children,
}: {
  role: Session["role"];
  loginPath?: string;
  children: ReactNode;
}) {
  const session = useSession();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const allowed = session?.role === role;

  useEffect(() => {
    if (session === undefined || allowed) return;
    const next = role === "admin" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
    navigate(`${loginPath}${next}`, { replace: true });
  }, [session, allowed, role, loginPath, pathname, search, navigate]);

  if (!allowed) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center" aria-busy="true">
        <span className="sr-only">Loading…</span>
      </div>
    );
  }
  return <>{children}</>;
}
