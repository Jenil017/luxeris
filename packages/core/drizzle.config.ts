import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Credentials come from packages/core/.env (gitignored).
config({ quiet: true });

export default defineConfig({
  dialect: "turso",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.TURSO_DATABASE_URL!,
    authToken: process.env.TURSO_AUTH_TOKEN,
  },
});
