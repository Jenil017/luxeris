// URL-backed filters + cursor-paged lists. A filtered list is a place, not a
// mood: every filter lives in the query string (replace, never push).
import { useMemo } from "react";
import { useSearchParams } from "react-router";
import { useInfiniteQuery, type InfiniteData, type UseInfiniteQueryResult } from "@tanstack/react-query";
import { api } from "@lux/ui/api";
import { qk } from "./lib";
import type { Page } from "./types";

export interface Option {
  value: string;
  label: string;
}

export type FilterDef =
  | { kind: "multi"; key: string; label: string; options: Option[] }
  | { kind: "select"; key: string; label: string; anyLabel: string; options: Option[] }
  | { kind: "date"; label: string; from: string; to: string }
  | { kind: "amount"; label: string; min: string; max: string };

const keysOf = (d: FilterDef) =>
  d.kind === "date" ? [d.from, d.to] : d.kind === "amount" ? [d.min, d.max] : [d.key];

export function useFilters(defs: FilterDef[]) {
  const [params, setParams] = useSearchParams();
  const get = (key: string) => params.get(key) ?? "";

  function set(updates: Record<string, string | null>) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(updates)) {
          if (v) next.set(k, v);
          else next.delete(k);
        }
        return next;
      },
      { replace: true },
    );
  }

  const count = defs.filter((d) => keysOf(d).some((k) => params.get(k))).length;
  return {
    defs,
    get,
    getList: (key: string) => get(key).split(",").filter(Boolean),
    set,
    /** Active facet filters (a from/to range counts once; search is not a filter). */
    count,
    isFiltered: count > 0 || !!get("q"),
    clear: () => set(Object.fromEntries(["q", ...defs.flatMap(keysOf)].map((k) => [k, null]))),
  };
}

export type Filters = ReturnType<typeof useFilters>;

export type InfiniteList<T> = UseInfiniteQueryResult<InfiniteData<Page<T>>> & {
  rows: T[];
  /** From the first page's server count — never from loaded rows. */
  total: number | null;
};

export function useInfiniteList<T>(resource: "orders" | "products" | "customers"): InfiniteList<T> {
  const [params] = useSearchParams();
  const query = new URLSearchParams(
    [...params.entries()].filter(([k, v]) => v && k !== "cursor").sort(([a], [b]) => a.localeCompare(b)),
  ).toString();

  const result = useInfiniteQuery({
    queryKey: qk.list(resource, query),
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams(query);
      if (pageParam != null) p.set("cursor", String(pageParam));
      return api<Page<T>>(`/admin/${resource}?${p}`);
    },
    initialPageParam: null as number | null,
    getNextPageParam: (last) => last.nextCursor,
  });

  const rows = useMemo(() => result.data?.pages.flatMap((p) => p.rows) ?? [], [result.data]);
  return { ...result, rows, total: result.data?.pages[0]?.total ?? null };
}
