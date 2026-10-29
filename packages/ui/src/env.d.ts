/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_MEDIA_URL?: string;
  readonly VITE_CF_BEACON_TOKEN?: string;
  /** Storefront origin (admin app's "View store" link). */
  readonly VITE_STORE_URL?: string;
}
