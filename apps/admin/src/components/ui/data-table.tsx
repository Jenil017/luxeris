// DataTable: one column definition drives the ≥md table AND the <md cards.
// ListView wires it to an infinite list with every state a list can be in.
import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { humanizeError } from "@lux/ui/api";
import { cx } from "../../lib";
import type { InfiniteList } from "../../use-list";
import { Button } from "./button";
import { EmptyState, ErrorState, Skeleton } from "./page";

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Right-aligned, tabular figures. */
  numeric?: boolean;
  /** Where the value sits on a phone card (default "field"). Exactly one "title". */
  card?: "title" | "aside" | "sub" | "field" | "action" | "none";
  /** Always shown; not offered in the column picker. */
  pinned?: boolean;
  defaultHidden?: boolean;
  /** Extra classes for the header cell (widths). */
  thClassName?: string;
}

// Clicks that start on these never trigger row navigation.
const INTERACTIVE = "a, button, input, select, textarea, label, summary, [role=button], [role=switch], [data-no-row-nav]";

function DataTable<T>({
  columns,
  rows,
  rowKey,
  rowHref,
  loading,
  loadingMore,
  empty,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  rowHref: (row: T) => string;
  loading: boolean;
  loadingMore: boolean;
  empty: ReactNode;
}) {
  const navigate = useNavigate();
  const title = columns.find((c) => c.card === "title") ?? columns[0]!;
  const asides = columns.filter((c) => c.card === "aside");
  const subs = columns.filter((c) => c.card === "sub");
  const fields = columns.filter((c) => (c.card ?? "field") === "field");
  const actions = columns.filter((c) => c.card === "action");
  const skeletons = loading ? 8 : loadingMore ? 3 : 0;

  function onRowClick(e: MouseEvent<HTMLTableRowElement>, href: string) {
    if ((e.target as Element).closest(INTERACTIVE)) return;
    if (window.getSelection()?.toString()) return; // the user is selecting text
    if (e.metaKey || e.ctrlKey) window.open(href, "_blank", "noopener");
    else navigate(href);
  }

  return (
    <>
      {/* ≥md: real table, scrolls inside its own frame. */}
      <div className="hidden w-full overflow-x-auto rounded-xl border border-line bg-white md:block">
        <table className="w-full min-w-[900px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-line bg-cream/60">
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={cx(
                    "px-4 py-2.5 text-[11px] font-semibold tracking-wider whitespace-nowrap text-muted uppercase",
                    c.numeric ? "text-right" : "text-left",
                    c.thClassName,
                  )}
                >
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {!loading && rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length}>{empty}</td>
              </tr>
            ) : null}
            {!loading
              ? rows.map((row) => {
                  const href = rowHref(row);
                  return (
                    <tr key={rowKey(row)} onClick={(e) => onRowClick(e, href)} className="cursor-pointer transition-colors hover:bg-cream">
                      {columns.map((c, i) => (
                        <td key={c.key} className={cx("px-4 py-3 align-middle", c.numeric && "text-right tabular-nums")}>
                          {i === 0 ? (
                            <Link to={href} className="font-medium text-ink hover:text-primary">
                              {c.cell(row)}
                            </Link>
                          ) : (
                            c.cell(row)
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })
              : null}
            {Array.from({ length: skeletons }, (_, i) => (
              <tr key={`sk-${i}`} aria-hidden="true">
                {columns.map((c) => (
                  <td key={c.key} className="px-4 py-3.5">
                    <Skeleton className={cx("h-4", c.numeric ? "ml-auto w-16" : c === title ? "w-40" : "w-24")} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* <md: one card per record — title + status/figure, a muted sub-line, fields three across. */}
      <div className="md:hidden">
        {!loading && rows.length === 0 ? <div className="rounded-xl border border-line bg-white">{empty}</div> : null}
        <ul className="space-y-2">
          {!loading
            ? rows.map((row) => (
                <li
                  key={rowKey(row)}
                  className="relative rounded-xl border border-line bg-white p-3.5 transition-colors has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-primary hover:border-primary/40"
                >
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <Link
                        to={rowHref(row)}
                        className="block font-medium text-ink after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:outline-none"
                      >
                        {title.cell(row)}
                      </Link>
                      {subs.length ? (
                        <p className="mt-0.5 truncate text-sm text-muted">
                          {subs.map((c, i) => (
                            <span key={c.key}>
                              {i > 0 ? " · " : null}
                              {c.cell(row)}
                            </span>
                          ))}
                        </p>
                      ) : null}
                    </div>
                    {asides.length ? (
                      <div className="flex shrink-0 flex-col items-end gap-1 text-sm">
                        {asides.map((c) => (
                          <span key={c.key} className={cx(c.numeric && "font-medium tabular-nums")}>
                            {c.cell(row)}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  {fields.length ? (
                    <dl className="mt-3 grid grid-cols-3 gap-x-3 gap-y-2">
                      {fields.map((c) => (
                        <div key={c.key} className="min-w-0">
                          <dt className="truncate text-[11px] font-semibold text-muted">{c.header}</dt>
                          <dd className={cx("text-sm break-words", c.numeric && "tabular-nums")}>{c.cell(row)}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                  {actions.length ? (
                    <div className="relative z-10 mt-3 flex flex-wrap gap-2">
                      {actions.map((c) => (
                        <span key={c.key}>{c.cell(row)}</span>
                      ))}
                    </div>
                  ) : null}
                </li>
              ))
            : null}
          {Array.from({ length: skeletons }, (_, i) => (
            <li key={`sk-${i}`} aria-hidden="true" className="rounded-xl border border-line bg-white p-3.5">
              <div className="flex justify-between gap-3">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-16" />
              </div>
              <Skeleton className="mt-2 h-3.5 w-48" />
              <div className="mt-3 grid grid-cols-3 gap-3">
                <Skeleton className="h-8" />
                <Skeleton className="h-8" />
                <Skeleton className="h-8" />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

/** Loads the next page when the sentinel nears the viewport; shows the end marker. */
function InfiniteScroll({ list, noun }: { list: InfiniteList<unknown>; noun: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = list;

  useEffect(() => {
    const el = ref.current;
    if (!el || !hasNextPage || isFetchingNextPage || isFetchNextPageError) return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) void fetchNextPage();
    }, { rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage]);

  return (
    <div ref={ref} className="py-5 text-center text-xs text-muted">
      {isFetchNextPageError ? (
        <div role="alert" className="flex flex-col items-center gap-2">
          <p className="text-sm text-ink">{humanizeError(list.error, "We couldn't load more. Please try again.")}</p>
          <Button size="sm" onClick={() => void fetchNextPage()}>
            Try again
          </Button>
        </div>
      ) : !hasNextPage && list.rows.length > 0 ? (
        <p>
          All {list.total ?? list.rows.length} {noun} shown
        </p>
      ) : null}
    </div>
  );
}

export function ListView<T>({
  list,
  columns,
  rowKey,
  rowHref,
  noun,
  empty,
  filtered,
  onClear,
}: {
  list: InfiniteList<T>;
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  rowHref: (row: T) => string;
  noun: string;
  empty: { icon: ReactNode; title: string; description: string; action?: ReactNode };
  filtered: boolean;
  onClear: () => void;
}) {
  if (list.isError && !list.isFetchNextPageError) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />;

  const emptyNode = filtered ? (
    <EmptyState
      icon={empty.icon}
      title={`No ${noun} match these filters`}
      description="Try a different search, or clear the filters to see everything."
      action={<Button onClick={onClear}>Clear filters</Button>}
    />
  ) : (
    <EmptyState {...empty} />
  );

  return (
    <>
      <DataTable
        columns={columns}
        rows={list.rows}
        rowKey={rowKey}
        rowHref={rowHref}
        loading={list.isPending}
        loadingMore={list.isFetchingNextPage}
        empty={emptyNode}
      />
      <InfiniteScroll list={list as InfiniteList<unknown>} noun={noun} />
    </>
  );
}
