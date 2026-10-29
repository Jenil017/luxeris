import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { api, ApiError } from "./api";

/**
 * Fetch a paginated admin listing for the current `?q=&page=`. Results are
 * tagged with the URL they were loaded for, so a stale response is never shown
 * while the next one is in flight (and late responses are ignored).
 */
export function useAdminList<T>(path: string, failure: string) {
  const [searchParams] = useSearchParams();
  const q = searchParams.get("q") ?? "";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  const url = `${path}${params.size ? `?${params}` : ""}`;

  const [result, setResult] = useState<{ url: string; data?: T; error?: string } | null>(null);

  useEffect(() => {
    let live = true;
    api<T>(url)
      .then((data) => live && setResult({ url, data }))
      .catch((err: unknown) => {
        if (live) setResult({ url, error: err instanceof ApiError ? err.message : failure });
      });
    return () => {
      live = false;
    };
  }, [url, failure]);

  const current = result?.url === url ? result : null;
  return { q, page, data: current?.data ?? null, error: current?.error ?? null };
}
