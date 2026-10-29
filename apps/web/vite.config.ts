import { reactRouter } from "@react-router/dev/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [cloudflare({ viteEnvironment: { name: "ssr" } }), tailwindcss(), reactRouter()],
    resolve: { tsconfigPaths: true },
    // Shared @lux/core/site reads process.env.SITE_URL; inline it so the value is
    // identical on server and client (no hydration mismatch, no `process` in the browser).
    define: {
      "process.env.SITE_URL": JSON.stringify(env.SITE_URL ?? "http://localhost:5173"),
    },
  };
});
