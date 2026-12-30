// Admin-managed configuration, cached for the session: dropdowns read master
// lists and thresholds read store settings from here (same keys as the editors).
import { useQuery } from "@tanstack/react-query";
import { api } from "@lux/ui/api";
import { DEFAULT_STORE, type StoreSettings } from "@lux/core/store";
import type { MasterKind, MasterRow } from "@lux/core/masters";
import { qk } from "./lib";

const STALE = 5 * 60_000;

/** Every row of a list (active and off), sorted. */
export function useMasters(kind: MasterKind): MasterRow[] {
  return (
    useQuery({ queryKey: qk.masters(kind), queryFn: () => api<{ rows: MasterRow[] }>(`/admin/masters/${kind}`), staleTime: STALE }).data?.rows ?? []
  );
}

/** Key → label for showing a stored key (falls back to the key itself). */
export const masterLabel = (rows: MasterRow[], key: string | null | undefined) => (key ? (rows.find((r) => r.key === key)?.label ?? key) : "");

export function useSettings(): StoreSettings {
  return (
    useQuery({ queryKey: qk.settings, queryFn: () => api<{ settings: StoreSettings }>("/admin/settings"), staleTime: STALE }).data?.settings ??
    DEFAULT_STORE
  );
}
