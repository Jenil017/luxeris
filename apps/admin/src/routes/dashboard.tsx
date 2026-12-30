import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { api } from "@lux/ui/api";
import { formatINR } from "@lux/core/format";
import { orderNumber } from "@lux/core/orders";
import { ErrorState, PageHeader, Panel, Skeleton, Thumb } from "../components/ui/page";
import { METHOD_LABEL, PaymentBadge } from "../components/ui/status-badge";
import { ArrowRightIcon } from "@lux/ui/icons";
import { cx, isoDay, qk, shortDate } from "../lib";
import type { Stats } from "../types";

type Kpis = Stats["kpis"];

// Every tile is a number someone acts on, says what it counts, and opens the list behind it.
const TILES: {
  key: keyof Kpis;
  label: string;
  hint: string;
  href: (since: string) => string;
  money?: boolean;
  alert?: boolean;
  wide?: boolean;
}[] = [
  { key: "toPack", label: "To pack", hint: "Confirmed, not packed yet", href: () => "/orders?status=confirmed", alert: true },
  { key: "inTransit", label: "In transit", hint: "Shipped or out for delivery", href: () => "/orders?status=shipped,out_for_delivery" },
  { key: "codPending", label: "COD to collect", hint: "Cash on delivery not collected yet", href: () => "/orders?method=cod&payment=pending&status=confirmed,packed,shipped,out_for_delivery,delivered" },
  { key: "lowStock", label: "Low stock", hint: "On sale, at or below the low-stock level", href: () => "/products?stock=low", alert: true },
  { key: "outOfStock", label: "Out of stock", hint: "On sale but sold out: customers can't buy", href: () => "/products?stock=out", alert: true },
  { key: "newCustomers30d", label: "New customers", hint: "Signed up in the last 30 days", href: (s) => `/customers?from=${s}` },
  { key: "revenue30d", label: "Revenue, last 30 days", hint: "Money received: online payments plus COD cash collected", href: (s) => `/orders?payment=paid&from=${s}`, money: true, wide: true },
];

const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

function KpiTile({ tile, kpis, since }: { tile: (typeof TILES)[number]; kpis: Kpis | undefined; since: string }) {
  const value = kpis?.[tile.key];
  const attention = tile.alert && !!value;
  const body = (
    <>
      <p className="text-[13px] font-medium text-muted">{tile.label}</p>
      {value === undefined ? (
        <Skeleton className="mt-2 h-8 w-20" />
      ) : (
        <p className={cx("mt-1 text-[1.75rem] leading-tight font-semibold tabular-nums", attention ? "text-berry" : "text-ink")}>
          {tile.money ? formatINR(value) : value.toLocaleString("en-IN")}
        </p>
      )}
      <p className="mt-1 text-xs text-muted">{tile.hint}</p>
    </>
  );
  const cls = cx("group block rounded-xl border border-line bg-white p-3.5 transition-colors sm:p-5", tile.wide && "col-span-2");
  if (!kpis) return <div className={cls}>{body}</div>;
  return (
    <Link to={tile.href(since)} className={cx(cls, "hover:border-primary/50")}>
      {body}
    </Link>
  );
}

function ListSkeleton() {
  return (
    <ul aria-hidden="true" className="divide-y divide-line">
      {Array.from({ length: 4 }, (_, i) => (
        <li key={i} className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-16" />
        </li>
      ))}
    </ul>
  );
}

const rowLink = "flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-cream sm:px-5";

export default function Dashboard() {
  const { data, error, refetch } = useQuery({ queryKey: qk.stats, queryFn: () => api<Stats>("/admin/stats") });
  const since = data ? isoDay(new Date(data.since)) : "";

  return (
    <>
      <PageHeader title="Dashboard" subtitle={today} />

      {error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {TILES.map((t) => (
              <KpiTile key={t.key} tile={t} kpis={data?.kpis} since={since} />
            ))}
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <Panel
              title="Orders to pack"
              action={
                <Link to="/orders?status=confirmed" className="inline-flex min-h-11 items-center gap-1 text-sm text-primary hover:underline md:min-h-0">
                  View all <ArrowRightIcon size={14} />
                </Link>
              }
            >
              {!data ? (
                <ListSkeleton />
              ) : data.toPack.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-muted sm:px-5">Nothing waiting to be packed. New confirmed orders land here, oldest first.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {data.toPack.map((o) => (
                    <li key={o.id}>
                      <Link to={`/orders/${o.id}`} className={rowLink}>
                        <Thumb src={o.firstItemImage} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            <span className="font-mono">#{orderNumber(o.id)}</span> · {o.customerName}
                          </span>
                          <span className="block truncate text-sm text-ink/80">
                            {o.firstItemName ?? "—"}
                            {o.lineCount > 1 ? ` + ${o.lineCount - 1} more` : ""}
                          </span>
                          <span className="block text-xs text-muted">
                            Placed {shortDate(o.createdAt)} · {METHOD_LABEL[o.paymentMethod] ?? o.paymentMethod}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          <span className="text-sm font-medium tabular-nums">{formatINR(o.total)}</span>
                          <PaymentBadge status={o.paymentStatus} method={o.paymentMethod} />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel
              title="Low stock"
              action={
                <Link to="/products?stock=low" className="inline-flex min-h-11 items-center gap-1 text-sm text-primary hover:underline md:min-h-0">
                  View all <ArrowRightIcon size={14} />
                </Link>
              }
            >
              {!data ? (
                <ListSkeleton />
              ) : data.lowStock.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-muted sm:px-5">Every product on sale has 10 or more in stock.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {data.lowStock.map((p) => (
                    <li key={p.id}>
                      <Link to={`/products/${p.id}`} className={rowLink}>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</span>
                        <span className={cx("shrink-0 text-sm tabular-nums", p.stock <= 0 ? "font-medium text-berry" : "text-ink")}>
                          {p.stock <= 0 ? "Out of stock" : `${p.stock} left`}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </>
      )}
    </>
  );
}
