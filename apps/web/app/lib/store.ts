import { useRouteLoaderData } from "react-router";
import { DEFAULT_STORE, type StoreSettings } from "@lux/core/store";
import type { CategoryMeta } from "@lux/core/types";
import type { loader } from "~/root";

/** Admin-edited store settings, loaded once by the root route. */
export function useStore(): StoreSettings {
  return useRouteLoaderData<typeof loader>("root")?.store ?? DEFAULT_STORE;
}

/** Active categories (Admin → Master config), for navigation. */
export function useCategories(): CategoryMeta[] {
  return useRouteLoaderData<typeof loader>("root")?.categories ?? [];
}
