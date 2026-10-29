import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// Static SPA: built to ./dist and served by the lux-admin Worker's asset handler.
export default defineConfig({
  plugins: [tailwindcss()],
  build: {
    rolldownOptions: {
      // React Query ships "use client" markers; meaningless in a client-only SPA.
      onwarn(warning, warn) {
        if (warning.code !== "MODULE_LEVEL_DIRECTIVE") warn(warning);
      },
    },
  },
});
