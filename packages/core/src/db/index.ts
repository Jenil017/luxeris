import { drizzle } from "drizzle-orm/libsql/web";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";

// Turso over HTTP (works in Workers and Node). Created lazily on first use so
// env (process.env, populated by nodejs_compat) is read at request time.
let instance: LibSQLDatabase<typeof schema> | undefined;

function client(): LibSQLDatabase<typeof schema> {
  if (instance) return instance;
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) throw new Error("TURSO_DATABASE_URL is not set");
  instance = drizzle({
    connection: { url, authToken: process.env.TURSO_AUTH_TOKEN },
    schema,
  });
  return instance;
}

export const db = new Proxy({} as LibSQLDatabase<typeof schema>, {
  get: (_t, prop) => {
    const c = client();
    const v: unknown = Reflect.get(c, prop);
    return typeof v === "function" ? v.bind(c) : v;
  },
});
